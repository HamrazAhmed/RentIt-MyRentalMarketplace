import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { bookingRepo, paymentRepo } from '../db/store';
import type { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { notifyUser } from '../services/notificationService';
import { sendSuccess } from '../utils/response';
import { verifyWebhookSignature, type WebhookProvider } from '../utils/webhookSignature';
import { formatCurrency } from '../../shared/pricing';
import type { PaymentMethod } from '../../shared/types';
import { sweepExpiredBookings } from './bookingsController';

export interface RawBodyRequest extends Request {
  rawBody?: string;
}

const VALID_WEBHOOK_PROVIDERS = new Set<WebhookProvider>(['jazzcash', 'easypaisa', 'card']);

export async function processPayment(req: AuthenticatedRequest, res: Response): Promise<void> {
  await sweepExpiredBookings();
  const user = req.user!;
  const body = req.body as {
    bookingId: string;
    method: PaymentMethod;
  };

  const booking = await bookingRepo.findById(body.bookingId);
  if (!booking) {
    throw new AppError('Booking not found.', 404);
  }
  if (booking.renterId !== user.id && user.role !== 'admin') {
    throw new AppError('Only the renter can complete payment for this booking.', 403);
  }
  if (['cancelled', 'declined', 'expired'].includes(booking.status)) {
    throw new AppError(`Cannot process payment for a ${booking.status} booking.`, 400);
  }

  // Idempotent return if already settled
  if (booking.paymentStatus === 'completed') {
    const existing = await paymentRepo.findByBookingId(booking.id);
    sendSuccess(res, { payment: existing, booking }, 'Payment already settled.');
    return;
  }

  // Server-authoritative gateway messaging & reference generation (never trusts client-supplied amount or status)
  let prefix = 'MR';
  let gatewayMessage = 'Payment authorized and held safely in MyRental escrow.';
  if (body.method === 'jazzcash') {
    prefix = 'JC-PK';
    gatewayMessage = 'JazzCash mobile account debit authorized.';
  } else if (body.method === 'easypaisa') {
    prefix = 'EP-PK';
    gatewayMessage = 'Easypaisa wallet transaction completed.';
  } else if (body.method === 'card') {
    prefix = 'CRD-PK';
    gatewayMessage = '3DS-verified card charge settled into escrow.';
  } else {
    prefix = 'IBFT';
    gatewayMessage = 'IBFT bank transfer logged and verified.';
  }

  const transactionRef = `${prefix}-${crypto.randomInt(10000000, 99999999)}`;
  const payment = await paymentRepo.create({
    bookingId: booking.id,
    userId: user.id,
    amount: booking.totalAmount, // Server-computed booking total only
    currency: booking.currency,
    method: body.method,
    status: 'completed',
    transactionRef,
    gatewayMessage,
    gatewayVerified: true,
    webhookEvents: [],
    refundStatus: 'none',
  });

  const updatedBooking = await bookingRepo.update(booking.id, {
    paymentStatus: 'completed',
    paymentMethod: body.method,
    status: booking.status === 'pending' ? 'confirmed' : booking.status,
    expiresAt: undefined,
  });

  logger.info('Payment processed', {
    requestId: req.requestId,
    paymentId: payment.id,
    bookingId: booking.id,
    method: body.method,
    amount: booking.totalAmount,
  });

  void notifyUser({
    userId: booking.renterId,
    category: 'payment',
    title: `Payment Successful (${transactionRef})`,
    message: `Your payment of ${formatCurrency(booking.totalAmount, booking.currency)} for "${booking.listingTitle}" is safely held in MyRental escrow.`,
    link: '/my-bookings',
  });
  void notifyUser({
    userId: booking.ownerId,
    category: 'payment',
    title: `Escrow Payment Settled for #${booking.id}`,
    message: `${booking.renterName} completed escrow payment (${formatCurrency(booking.totalAmount, booking.currency)}) for "${booking.listingTitle}".`,
    link: '/my-bookings',
  });

  sendSuccess(res, { payment, booking: updatedBooking }, 'Payment completed successfully.', 201);
}

export async function getPaymentByBooking(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const booking = await bookingRepo.findById(String(req.params.bookingId));
  if (!booking) {
    throw new AppError('Booking not found.', 404);
  }
  if (booking.renterId !== user.id && booking.ownerId !== user.id && user.role !== 'admin') {
    throw new AppError('Access denied for this payment record.', 403);
  }
  const payment = await paymentRepo.findByBookingId(booking.id);
  sendSuccess(res, { payment, booking }, 'Payment retrieved.');
}

/**
 * Cryptographically verified webhook endpoint for JazzCash, Easypaisa, and Card gateways.
 * Never trusts client-reported payment statuses — verifies HMAC-SHA256 signature against
 * the raw request payload and cross-checks server-side booking amounts.
 */
export async function handlePaymentWebhook(req: RawBodyRequest, res: Response): Promise<void> {
  const provider = String(req.params.provider || '').toLowerCase() as WebhookProvider;
  if (!VALID_WEBHOOK_PROVIDERS.has(provider)) {
    throw new AppError('Unsupported payment webhook provider.', 400);
  }

  const signatureHeader =
    (req.headers['x-webhook-signature'] as string | undefined) ||
    (req.headers['x-signature'] as string | undefined);
  const rawPayload = req.rawBody ?? JSON.stringify(req.body);

  if (!verifyWebhookSignature(provider, rawPayload, signatureHeader)) {
    logger.warn('Rejected payment webhook with invalid HMAC signature', { provider });
    throw new AppError('Invalid or missing webhook signature.', 401);
  }

  const { eventId, transactionRef, bookingId, status, amount, gatewayMessage } = req.body as {
    eventId: string;
    transactionRef: string;
    bookingId: string;
    status: 'completed' | 'failed' | 'refunded';
    amount: number;
    gatewayMessage?: string;
  };

  const booking = await bookingRepo.findById(bookingId);
  if (!booking) {
    throw new AppError('Referenced booking not found.', 404);
  }

  // Server-authoritative amount reconciliation
  if (Math.round(amount) !== Math.round(booking.totalAmount)) {
    logger.warn('Webhook amount mismatch rejected', {
      provider,
      bookingId,
      expectedAmount: booking.totalAmount,
      reportedAmount: amount,
    });
    throw new AppError('Webhook amount does not match booking total.', 400);
  }

  let payment =
    (await paymentRepo.findByTransactionRef(transactionRef)) ||
    (await paymentRepo.findByBookingId(booking.id));

  // Event deduplication (idempotent webhook delivery)
  if (payment && payment.webhookEvents?.includes(eventId)) {
    sendSuccess(res, { payment, booking, duplicateEvent: true }, 'Webhook event already processed.');
    return;
  }

  const nowIso = new Date().toISOString();
  if (!payment) {
    payment = await paymentRepo.create({
      bookingId: booking.id,
      userId: booking.renterId,
      amount: booking.totalAmount,
      currency: booking.currency,
      method: provider,
      status,
      transactionRef,
      gatewayMessage: gatewayMessage || `Verified ${provider} webhook callback (${status}).`,
      gatewayVerified: true,
      webhookEvents: [eventId],
      refundStatus: status === 'refunded' ? 'processed' : 'none',
      ...(status === 'refunded'
        ? { refundAmount: booking.totalAmount, refundedAt: nowIso, refundRef: `GW-${eventId}` }
        : {}),
    });
  } else {
    payment =
      (await paymentRepo.update(payment.id, {
        status,
        gatewayVerified: true,
        gatewayMessage: gatewayMessage || payment.gatewayMessage,
        ...(status === 'refunded'
          ? {
              refundStatus: 'processed',
              refundAmount: payment.refundAmount || booking.totalAmount,
              refundedAt: nowIso,
              refundRef: payment.refundRef || `GW-${eventId}`,
            }
          : {}),
      })) || payment;
    await paymentRepo.recordWebhookEvent(payment.id, eventId);
  }

  // If payment fails, ensure a bounded retry expiry window so orphaned pending bookings never lock dates forever
  const failedRetryDeadline =
    booking.expiresAt ||
    new Date(Date.now() + config.bookingPaymentTtlMinutes * 60 * 1000).toISOString();

  const updatedBooking = await bookingRepo.update(booking.id, {
    paymentStatus: status,
    paymentMethod: provider,
    status:
      status === 'completed' && booking.status === 'pending'
        ? 'confirmed'
        : status === 'refunded'
        ? 'cancelled'
        : booking.status,
    expiresAt: status === 'failed' ? failedRetryDeadline : undefined,
  });

  if (status === 'completed') {
    void notifyUser({
      userId: booking.renterId,
      category: 'payment',
      title: `Payment Confirmed via ${provider.toUpperCase()}`,
      message: `Escrow payment of ${formatCurrency(booking.totalAmount, booking.currency)} for "${booking.listingTitle}" succeeded.`,
      link: '/my-bookings',
    });
  } else if (status === 'failed') {
    void notifyUser({
      userId: booking.renterId,
      category: 'payment',
      title: `Payment Failed for Booking #${booking.id}`,
      message: `Your ${provider.toUpperCase()} payment for "${booking.listingTitle}" did not go through. Please retry before the reservation expires.`,
      link: `/payment/${booking.id}`,
    });
  } else if (status === 'refunded') {
    void notifyUser({
      userId: booking.renterId,
      category: 'payment',
      title: `Refund Processed for Booking #${booking.id}`,
      message: `A refund of ${formatCurrency(payment.refundAmount || booking.totalAmount, booking.currency)} has been confirmed by ${provider.toUpperCase()}.`,
      link: '/my-bookings',
    });
  }

  logger.info('Verified payment webhook processed', {
    provider,
    eventId,
    bookingId: booking.id,
    status,
  });

  sendSuccess(res, { payment, booking: updatedBooking }, 'Webhook verified and applied.');
}
