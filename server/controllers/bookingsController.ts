import type { Response } from 'express';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { bookingRepo, listingRepo, paymentRepo } from '../db/store';
import type { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { notifyUser } from '../services/notificationService';
import { withListingBookingLock } from '../utils/bookingLock';
import { sendSuccess } from '../utils/response';
import {
  calculateBookingPrice,
  calculateCancellationRefund,
  formatCurrency,
  hasDateOverlap,
} from '../../shared/pricing';

/**
 * Runs stale unpaid/failed booking expiry cleanup and notifies affected renters.
 * Safe to invoke lazily on booking/listing reads or on a background interval.
 */
export async function sweepExpiredBookings(): Promise<number> {
  const expired = await bookingRepo.expireStalePendingBookings();
  for (const b of expired) {
    logger.info('Expired unpaid booking automatically', {
      bookingId: b.id,
      listingId: b.listingId,
      renterId: b.renterId,
    });
    void notifyUser({
      userId: b.renterId,
      category: 'booking',
      title: `Booking #${b.id} Expired`,
      message: `Your reservation for "${b.listingTitle}" (${b.startDate} to ${b.endDate}) expired because payment was not completed within ${config.bookingPaymentTtlMinutes} minutes. The dates have been released.`,
      link: '/my-bookings',
    });
  }
  return expired.length;
}

export async function listBookings(req: AuthenticatedRequest, res: Response): Promise<void> {
  await sweepExpiredBookings();
  const user = req.user!;
  const view =
    typeof req.query.view === 'string'
      ? req.query.view
      : typeof req.query.role === 'string'
      ? req.query.role
      : undefined;

  if (view === 'owner') {
    const bookings = await bookingRepo.list({ ownerId: user.id });
    sendSuccess(res, { bookings }, 'Owner bookings retrieved.');
    return;
  }
  if (view === 'all' && user.role === 'admin') {
    const bookings = await bookingRepo.list();
    sendSuccess(res, { bookings }, 'All platform bookings retrieved.');
    return;
  }
  const bookings = await bookingRepo.list({ renterId: user.id });
  sendSuccess(res, { bookings }, 'Renter bookings retrieved.');
}

export async function getBookingById(req: AuthenticatedRequest, res: Response): Promise<void> {
  await sweepExpiredBookings();
  const user = req.user!;
  const booking = await bookingRepo.findById(String(req.params.id));
  if (!booking) {
    throw new AppError('Booking not found.', 404);
  }
  if (booking.renterId !== user.id && booking.ownerId !== user.id && user.role !== 'admin') {
    throw new AppError('Access denied for this booking.', 403);
  }
  sendSuccess(res, { booking }, 'Booking retrieved.');
}

export async function createBooking(req: AuthenticatedRequest, res: Response): Promise<void> {
  await sweepExpiredBookings();
  const user = req.user!;
  const body = req.body as {
    listingId: string;
    startDate: string;
    endDate: string;
    guests: number;
    specialRequests: string;
    idempotencyKey?: string;
  };

  const headerIdempotencyKey =
    typeof req.headers['idempotency-key'] === 'string'
      ? req.headers['idempotency-key'].trim().slice(0, 120)
      : undefined;
  const idempotencyKey = headerIdempotencyKey || body.idempotencyKey;

  // Idempotent replay check before acquiring lock
  if (idempotencyKey) {
    const existing = await bookingRepo.findByIdempotencyKey(idempotencyKey, user.id);
    if (existing) {
      sendSuccess(res, { booking: existing, idempotentReplay: true }, 'Booking already created.', 200);
      return;
    }
  }

  const listing = await listingRepo.findById(body.listingId);
  if (!listing || listing.status !== 'active') {
    throw new AppError('Listing is not currently available for booking.', 404);
  }
  if (listing.ownerId === user.id) {
    throw new AppError('You cannot book your own listing.', 400);
  }
  const maxGuests = listing.maxGuests ?? 10;
  if (body.guests > maxGuests) {
    throw new AppError(`Maximum allowed guests for this listing is ${maxGuests}.`, 400);
  }

  const pricing = calculateBookingPrice({
    unitPrice: listing.price,
    period: listing.pricePeriod,
    securityDeposit: listing.securityDeposit,
    startDate: body.startDate,
    endDate: body.endDate,
  });

  const expiresAt = new Date(
    Date.now() + config.bookingPaymentTtlMinutes * 60 * 1000
  ).toISOString();

  // Atomic per-listing lock + MongoDB transaction (when replica set is available)
  const { booking, replayed } = await withListingBookingLock(listing.id, async (session) => {
    if (idempotencyKey) {
      const existingInLock = await bookingRepo.findByIdempotencyKey(idempotencyKey, user.id);
      if (existingInLock) {
        return { booking: existingInLock, replayed: true };
      }
    }

    const existingBookings = await bookingRepo.list({ listingId: listing.id });
    const conflicting = existingBookings.find(
      (b) =>
        (b.status === 'pending' || b.status === 'confirmed') &&
        hasDateOverlap(body.startDate, body.endDate, b.startDate, b.endDate)
    );
    if (conflicting) {
      throw new AppError(
        `These dates overlap with an existing reservation (${conflicting.startDate} to ${conflicting.endDate}).`,
        409
      );
    }

    const created = await bookingRepo.create(
      {
        listingId: listing.id,
        listingTitle: listing.title,
        listingImage: listing.images[0] || '',
        listingCity: listing.location.city,
        listingCategory: listing.category,
        renterId: user.id,
        renterName: `${user.firstName} ${user.lastName}`,
        renterEmail: user.email,
        ownerId: listing.ownerId,
        ownerName: listing.ownerName,
        startDate: body.startDate,
        endDate: body.endDate,
        durationUnits: pricing.durationUnits,
        pricePeriod: listing.pricePeriod,
        guests: body.guests,
        unitPrice: listing.price,
        subtotal: pricing.subtotal,
        serviceFee: pricing.serviceFee,
        securityDeposit: pricing.securityDeposit,
        totalAmount: pricing.totalAmount,
        currency: listing.currency,
        status: listing.instantBooking ? 'confirmed' : 'pending',
        paymentStatus: 'pending',
        specialRequests: body.specialRequests,
        hasReview: false,
        idempotencyKey,
        expiresAt,
      },
      session
    );

    return { booking: created, replayed: false };
  });

  if (!replayed) {
    void notifyUser({
      userId: listing.ownerId,
      category: 'booking',
      title: listing.instantBooking ? 'New Instant Booking Confirmed' : 'New Booking Request',
      message: `${booking.renterName} reserved "${listing.title}" for ${booking.startDate} to ${booking.endDate} (${formatCurrency(booking.totalAmount, booking.currency)}).`,
      link: '/my-bookings',
    });
    if (listing.instantBooking) {
      void notifyUser({
        userId: user.id,
        category: 'booking',
        title: `Booking #${booking.id} Confirmed`,
        message: `Your instant booking for "${listing.title}" is confirmed. Complete payment within ${config.bookingPaymentTtlMinutes} minutes to lock your dates.`,
        link: `/payment/${booking.id}`,
      });
    }
  }

  sendSuccess(
    res,
    { booking, ...(replayed ? { idempotentReplay: true } : {}) },
    replayed ? 'Booking already created.' : 'Booking created successfully.',
    replayed ? 200 : 201
  );
}

export async function updateBookingStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  await sweepExpiredBookings();
  const user = req.user!;
  const booking = await bookingRepo.findById(String(req.params.id));
  if (!booking) {
    throw new AppError('Booking not found.', 404);
  }

  const { action, reason } = req.body as {
    action: 'cancel' | 'accept' | 'decline' | 'complete';
    reason?: string;
  };
  const isOwner = booking.ownerId === user.id;
  const isRenter = booking.renterId === user.id;
  const isAdmin = user.role === 'admin';

  if (action === 'cancel') {
    if (!isRenter && !isOwner && !isAdmin) {
      throw new AppError('Access denied.', 403);
    }
    if (['completed', 'cancelled', 'declined', 'expired'].includes(booking.status)) {
      throw new AppError(`Cannot cancel a ${booking.status} booking.`, 400);
    }

    const cancelledBy: 'renter' | 'owner' | 'admin' = isAdmin
      ? 'admin'
      : isOwner
      ? 'owner'
      : 'renter';

    const refundCalc = calculateCancellationRefund({
      startDate: booking.startDate,
      cancelledBy,
      subtotal: booking.subtotal,
      serviceFee: booking.serviceFee,
      securityDeposit: booking.securityDeposit,
      totalAmount: booking.totalAmount,
      paymentStatus: booking.paymentStatus,
    });

    const nextPaymentStatus =
      booking.paymentStatus === 'completed' && refundCalc.eligibleAmount > 0
        ? 'refund_pending'
        : booking.paymentStatus;

    const cancelledAt = new Date().toISOString();
    const cancellationReason = reason?.trim() || `Cancelled by ${cancelledBy}.`;

    const updated = await bookingRepo.update(booking.id, {
      status: 'cancelled',
      paymentStatus: nextPaymentStatus,
      cancelledAt,
      cancelledBy,
      cancellationReason,
      refundEligibleAmount: refundCalc.eligibleAmount,
      refundPolicyTier: refundCalc.tier,
      expiresAt: undefined,
    });

    // Reflect pending refund request on the underlying Payment record if paid
    if (booking.paymentStatus === 'completed' && refundCalc.eligibleAmount > 0) {
      const payment = await paymentRepo.findByBookingId(booking.id);
      if (payment) {
        await paymentRepo.update(payment.id, {
          status: 'refund_pending',
          refundStatus: 'requested',
          refundAmount: refundCalc.eligibleAmount,
          refundReason: `${cancellationReason} (${refundCalc.tier})`,
        });
      }
    }

    const refundNote =
      refundCalc.eligibleAmount > 0
        ? ` Eligible refund: ${formatCurrency(refundCalc.eligibleAmount, booking.currency)} (${refundCalc.refundPercentOfTotal}%) queued for payout.`
        : ' No refund required.';

    void notifyUser({
      userId: booking.renterId,
      category: 'booking',
      title: `Booking #${booking.id} Cancelled`,
      message: `Your reservation for "${booking.listingTitle}" was cancelled by ${cancelledBy}.${refundNote}`,
      link: '/my-bookings',
    });
    void notifyUser({
      userId: booking.ownerId,
      category: 'booking',
      title: `Booking #${booking.id} Cancelled`,
      message: `Reservation for "${booking.listingTitle}" (${booking.startDate} to ${booking.endDate}) was cancelled by ${cancelledBy}. Dates are now open again.`,
      link: '/my-bookings',
    });

    sendSuccess(
      res,
      { booking: updated, refundEligibility: refundCalc },
      refundCalc.eligibleAmount > 0
        ? `Booking cancelled. Refund of ${formatCurrency(refundCalc.eligibleAmount, booking.currency)} queued.`
        : 'Booking cancelled and dates released.'
    );
    return;
  }

  if (action === 'accept' || action === 'decline') {
    if (!isOwner && !isAdmin) {
      throw new AppError('Only the listing host can accept or decline booking requests.', 403);
    }
    if (booking.status !== 'pending') {
      throw new AppError('Only pending booking requests can be accepted or declined.', 400);
    }
    const nextStatus = action === 'accept' ? 'confirmed' : 'declined';
    const updated = await bookingRepo.update(booking.id, {
      status: nextStatus,
      ...(action === 'decline'
        ? {
            cancelledAt: new Date().toISOString(),
            cancelledBy: isAdmin ? 'admin' : 'owner',
            cancellationReason: reason?.trim() || 'Declined by host.',
            expiresAt: undefined,
          }
        : {}),
    });

    void notifyUser({
      userId: booking.renterId,
      category: 'booking',
      title: action === 'accept' ? `Booking #${booking.id} Confirmed` : `Booking #${booking.id} Declined`,
      message:
        action === 'accept'
          ? `Great news! ${booking.ownerName} accepted your booking for "${booking.listingTitle}" (${booking.startDate} to ${booking.endDate}).`
          : `${booking.ownerName} declined your booking request for "${booking.listingTitle}".${reason ? ` Note: ${reason}` : ''}`,
      link: action === 'accept' && booking.paymentStatus === 'pending' ? `/payment/${booking.id}` : '/my-bookings',
    });

    sendSuccess(res, { booking: updated }, `Booking ${action === 'accept' ? 'confirmed' : 'declined'}.`);
    return;
  }

  if (action === 'complete') {
    if (!isOwner && !isAdmin) {
      throw new AppError('Only the host or administrator can mark a booking completed.', 403);
    }
    const updated = await bookingRepo.update(booking.id, { status: 'completed' });
    void notifyUser({
      userId: booking.renterId,
      category: 'booking',
      title: `Booking #${booking.id} Completed`,
      message: `Your rental of "${booking.listingTitle}" has been marked complete. Share a verified review anytime!`,
      link: '/my-bookings',
    });
    sendSuccess(res, { booking: updated }, 'Booking marked as completed.');
  }
}
