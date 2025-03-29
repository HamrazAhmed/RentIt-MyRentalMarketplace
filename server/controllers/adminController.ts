import crypto from 'node:crypto';
import type { Response } from 'express';
import { logger } from '../config/logger';
import {
  auditLogRepo,
  bookingRepo,
  disputeRepo,
  listingRepo,
  paymentRepo,
  sanitizeUser,
  userRepo,
} from '../db/store';
import type { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { attachSignedEvidenceUrls } from '../middleware/upload';
import {
  getActiveEmailProviderName,
  notifyUser,
} from '../services/notificationService';
import { sendSuccess } from '../utils/response';
import { formatCurrency } from '../../shared/pricing';
import { sweepExpiredBookings } from './bookingsController';

async function recordAdminAudit(
  req: AuthenticatedRequest,
  entry: {
    action: string;
    targetType: 'user' | 'listing' | 'booking' | 'payment' | 'dispute' | 'verification';
    targetId: string;
    targetLabel?: string;
    details: string;
  }
) {
  const actor = req.user!;
  const log = await auditLogRepo.create({
    actorId: actor.id,
    actorName: `${actor.firstName} ${actor.lastName}`,
    actorEmail: actor.email,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    targetLabel: entry.targetLabel,
    details: entry.details,
    requestId: req.requestId,
  });
  logger.info(`Admin action: ${entry.action}`, {
    requestId: req.requestId,
    actorId: actor.id,
    targetType: entry.targetType,
    targetId: entry.targetId,
  });
  return log;
}

export async function getAdminOverview(_req: AuthenticatedRequest, res: Response): Promise<void> {
  await sweepExpiredBookings();

  const [users, listings, bookings, payments, disputes, auditLogs] = await Promise.all([
    userRepo.listAll(),
    listingRepo.list({ includeAllStatuses: true }),
    bookingRepo.list(),
    paymentRepo.listAll(),
    disputeRepo.list(),
    auditLogRepo.list(100),
  ]);

  const metrics = {
    totalUsers: users.length,
    suspendedUsers: users.filter((u) => u.suspended).length,
    pendingVerifications: users.filter(
      (u) => u.verificationStatus === 'pending' || u.verificationStatus === 'not_verified'
    ).length,
    activeListings: listings.filter((l) => l.status === 'active').length,
    totalListings: listings.length,
    totalBookings: bookings.length,
    grossVolume: payments
      .filter((p) => ['completed', 'refund_pending', 'partially_refunded'].includes(p.status))
      .reduce((sum, p) => sum + p.amount, 0),
    pendingRefunds: payments.filter((p) => p.refundStatus === 'requested').length,
    openDisputes: disputes.filter((d) => d.status === 'open' || d.status === 'under_review').length,
    emailProvider: getActiveEmailProviderName(),
  };

  sendSuccess(
    res,
    {
      metrics,
      users,
      listings,
      bookings,
      payments,
      disputes: disputes.map(attachSignedEvidenceUrls),
      auditLogs,
    },
    'Admin overview retrieved.'
  );
}

export async function suspendUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  const actor = req.user!;
  const targetId = String(req.params.id);
  const { suspended, reason } = req.body as { suspended: boolean; reason: string };

  if (targetId === actor.id) {
    throw new AppError('Administrators cannot suspend their own account.', 400);
  }

  const target = await userRepo.findById(targetId);
  if (!target) {
    throw new AppError('User account not found.', 404);
  }

  const now = new Date().toISOString();
  const effectiveReason = reason?.trim() || (suspended ? 'Policy violation under review' : 'Account reinstated by administrator');

  const updated = await userRepo.update(target.id, {
    suspended,
    suspendedReason: suspended ? effectiveReason : undefined,
    suspendedAt: suspended ? now : undefined,
  });

  if (suspended) {
    await userRepo.revokeAllRefreshTokens(target.id);
  }

  const auditLog = await recordAdminAudit(req, {
    action: suspended ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
    targetType: 'user',
    targetId: target.id,
    targetLabel: `${target.firstName} ${target.lastName} (${target.email})`,
    details: effectiveReason,
  });

  void notifyUser({
    userId: target.id,
    category: 'account',
    title: suspended ? 'Account Suspended' : 'Account Reactivated',
    message: suspended
      ? `Your MyRental account has been suspended. Reason: ${effectiveReason}. Contact support@myrental.pk to appeal.`
      : 'Your MyRental account has been reactivated. You can sign in and resume bookings normally.',
    link: '/contact',
    forceEmail: true,
  });

  sendSuccess(
    res,
    { user: updated ? sanitizeUser(updated) : sanitizeUser(target), auditLog },
    suspended ? 'User account suspended and active sessions revoked.' : 'User account reactivated.'
  );
}

export async function reviewUserVerification(req: AuthenticatedRequest, res: Response): Promise<void> {
  const targetId = String(req.params.id);
  const { decision, note } = req.body as { decision: 'approve' | 'reject'; note: string };

  const target = await userRepo.findById(targetId);
  if (!target) {
    throw new AppError('User account not found.', 404);
  }

  const isApproved = decision === 'approve';
  const nextStatus = isApproved ? 'verified' : 'rejected';
  const nextSteps = isApproved
    ? { email: true, phone: true, idCard: true, biometric: true, face: true }
    : { ...target.verificationSteps, idCard: false, biometric: false, face: false };

  const updated = await userRepo.update(target.id, {
    verificationStatus: nextStatus,
    verificationSteps: nextSteps,
  });

  await listingRepo.updateOwnerVerified(target.id, isApproved);

  const details =
    note?.trim() ||
    (isApproved ? 'Identity documents verified by Trust & Safety.' : 'Submitted verification details could not be validated.');

  const auditLog = await recordAdminAudit(req, {
    action: isApproved ? 'VERIFICATION_APPROVED' : 'VERIFICATION_REJECTED',
    targetType: 'verification',
    targetId: target.id,
    targetLabel: `${target.firstName} ${target.lastName} (${target.email})`,
    details,
  });

  void notifyUser({
    userId: target.id,
    category: 'verification',
    title: isApproved ? 'Verification Approved' : 'Verification Needs Attention',
    message: isApproved
      ? `Congratulations! Your MyRental identity verification has been approved. ${details}`
      : `Your identity verification request was declined. Reason: ${details}`,
    link: '/verification',
    forceEmail: true,
  });

  sendSuccess(
    res,
    { user: updated ? sanitizeUser(updated) : sanitizeUser(target), auditLog },
    isApproved ? 'User verification approved.' : 'User verification rejected.'
  );
}

export async function moderateListing(req: AuthenticatedRequest, res: Response): Promise<void> {
  const listingId = String(req.params.id);
  const { action, reason } = req.body as { action: 'activate' | 'pause' | 'remove'; reason: string };

  const listing = await listingRepo.findById(listingId);
  if (!listing) {
    throw new AppError('Listing not found.', 404);
  }

  const details = reason?.trim() || `Listing moderation action: ${action}`;
  let updatedListing = listing;

  if (action === 'remove') {
    await listingRepo.softDelete(listing.id);
    updatedListing = { ...listing, status: 'archived' };
  } else {
    const nextStatus = action === 'activate' ? 'active' : 'paused';
    updatedListing = (await listingRepo.update(listing.id, { status: nextStatus })) || listing;
  }

  const auditLog = await recordAdminAudit(req, {
    action: `LISTING_${action.toUpperCase()}`,
    targetType: 'listing',
    targetId: listing.id,
    targetLabel: listing.title,
    details,
  });

  void notifyUser({
    userId: listing.ownerId,
    category: 'account',
    title: `Listing "${listing.title}" ${action === 'remove' ? 'Removed' : action === 'pause' ? 'Paused' : 'Restored'}`,
    message: `An administrator updated your listing status to ${updatedListing.status}. Note: ${details}`,
    link: '/my-listings',
    forceEmail: true,
  });

  sendSuccess(res, { listing: updatedListing, auditLog }, `Listing ${action}d successfully.`);
}

export async function processAdminRefund(req: AuthenticatedRequest, res: Response): Promise<void> {
  const actor = req.user!;
  const paymentId = String(req.params.id);
  const { amount, reason, refundRef } = req.body as {
    amount?: number;
    reason: string;
    refundRef?: string;
  };

  const payment = await paymentRepo.findById(paymentId);
  if (!payment) {
    throw new AppError('Payment record not found.', 404);
  }
  if (payment.status === 'refunded' || payment.refundStatus === 'processed') {
    throw new AppError('This payment has already been refunded.', 409);
  }
  if (!['completed', 'refund_pending'].includes(payment.status)) {
    throw new AppError(`Cannot refund a payment with status "${payment.status}".`, 400);
  }

  const effectiveAmount = Math.round(amount ?? payment.refundAmount ?? payment.amount);
  if (effectiveAmount <= 0 || effectiveAmount > payment.amount) {
    throw new AppError(
      `Refund amount must be between 1 and ${payment.amount} ${payment.currency}.`,
      400
    );
  }

  const isPartial = effectiveAmount < payment.amount;
  const nextPaymentStatus = isPartial ? 'partially_refunded' : 'refunded';
  const resolvedRef =
    refundRef?.trim() || `RF-${crypto.randomInt(10000000, 99999999)}`;
  const refundedAt = new Date().toISOString();

  const updatedPayment = await paymentRepo.update(payment.id, {
    status: nextPaymentStatus,
    refundAmount: effectiveAmount,
    refundStatus: 'processed',
    refundReason: reason,
    refundedAt,
    refundedBy: `${actor.firstName} ${actor.lastName}`,
    refundRef: resolvedRef,
  });

  const booking = await bookingRepo.findById(payment.bookingId);
  const updatedBooking = booking
    ? await bookingRepo.update(booking.id, {
        paymentStatus: nextPaymentStatus,
        status: booking.status === 'pending' || booking.status === 'confirmed' ? 'cancelled' : booking.status,
      })
    : null;

  const auditLog = await recordAdminAudit(req, {
    action: isPartial ? 'PAYMENT_PARTIAL_REFUND' : 'PAYMENT_FULL_REFUND',
    targetType: 'payment',
    targetId: payment.id,
    targetLabel: `${payment.transactionRef} (${formatCurrency(effectiveAmount, payment.currency)})`,
    details: `${reason} [Ref: ${resolvedRef}]`,
  });

  if (booking) {
    void notifyUser({
      userId: booking.renterId,
      category: 'payment',
      title: `Refund Processed (${resolvedRef})`,
      message: `Your refund of ${formatCurrency(effectiveAmount, payment.currency)} for "${booking.listingTitle}" has been issued. Reason: ${reason}`,
      link: '/my-bookings',
      forceEmail: true,
    });
    void notifyUser({
      userId: booking.ownerId,
      category: 'payment',
      title: `Refund Issued for Booking #${booking.id}`,
      message: `An administrator processed a ${isPartial ? 'partial' : 'full'} refund of ${formatCurrency(effectiveAmount, payment.currency)} (Ref: ${resolvedRef}).`,
      link: '/my-bookings',
    });
  }

  sendSuccess(
    res,
    { payment: updatedPayment, booking: updatedBooking, auditLog },
    `Refund of ${formatCurrency(effectiveAmount, payment.currency)} processed (${resolvedRef}).`
  );
}

export async function listAuditLogs(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const auditLogs = await auditLogRepo.list(200);
  sendSuccess(res, { auditLogs }, 'Admin audit logs retrieved.');
}

export async function triggerExpiredBookingCleanup(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const expiredCount = await sweepExpiredBookings();
  const auditLog = await recordAdminAudit(req, {
    action: 'BOOKING_EXPIRY_SWEEP',
    targetType: 'booking',
    targetId: 'system',
    targetLabel: 'Stale unpaid bookings cleanup',
    details: `Manual expiry sweep expired ${expiredCount} unpaid booking(s).`,
  });
  sendSuccess(res, { expiredCount, auditLog }, `Expired ${expiredCount} stale booking(s).`);
}
