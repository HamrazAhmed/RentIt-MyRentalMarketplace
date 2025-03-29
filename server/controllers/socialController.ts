import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type { Response } from 'express';
import { logger } from '../config/logger';
import {
  adRepo,
  auditLogRepo,
  bookingRepo,
  conversationRepo,
  disputeRepo,
  emergencyRepo,
  listingRepo,
  notificationRepo,
  reviewRepo,
  sanitizeUser,
  userRepo,
} from '../db/store';
import type { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  attachSignedEvidenceUrls,
  MAX_DISPUTE_EVIDENCE_TOTAL,
  mimeForEvidenceFilename,
  persistDisputeEvidenceFiles,
  resolveSafeEvidencePath,
  verifyEvidenceSignature,
} from '../middleware/upload';
import { dispatchSupportEmail, notifyUser } from '../services/notificationService';
import { sendSuccess } from '../utils/response';
import { shouldShowAds } from '../../shared/rbac';

// --- REVIEWS ---
export async function listListingReviews(req: AuthenticatedRequest, res: Response): Promise<void> {
  const reviews = await reviewRepo.listByListing(String(req.params.listingId));
  sendSuccess(res, { reviews }, 'Listing reviews retrieved.');
}

export async function createReview(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const { bookingId, rating, comment } = req.body as {
    bookingId: string;
    rating: number;
    comment: string;
  };

  const booking = await bookingRepo.findById(bookingId);
  if (!booking) {
    throw new AppError('Booking not found.', 404);
  }
  if (booking.renterId !== user.id) {
    throw new AppError('Only the renter can review this booking.', 403);
  }
  const existingReview = await reviewRepo.findByBookingId(booking.id);
  if (existingReview) {
    throw new AppError('A review has already been submitted for this booking.', 409);
  }

  const review = await reviewRepo.create({
    listingId: booking.listingId,
    bookingId: booking.id,
    reviewerId: user.id,
    reviewerName: `${user.firstName} ${user.lastName}`,
    reviewerVerified: user.verificationStatus === 'verified',
    rating,
    comment,
  });

  await bookingRepo.update(booking.id, { hasReview: true });

  const allReviews = await reviewRepo.listByListing(booking.listingId);
  const avg = allReviews.reduce((sum, r) => sum + r.rating, 0) / Math.max(1, allReviews.length);
  await listingRepo.update(booking.listingId, {
    rating: Number(avg.toFixed(2)),
    reviewCount: allReviews.length,
  });

  sendSuccess(res, { review }, 'Review submitted successfully.', 201);
}

export async function respondToReview(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const review = await reviewRepo.findById(String(req.params.id));
  if (!review) {
    throw new AppError('Review not found.', 404);
  }
  const listing = await listingRepo.findById(review.listingId);
  if (!listing || (listing.ownerId !== user.id && user.role !== 'admin')) {
    throw new AppError('Only the listing host can respond to this review.', 403);
  }

  const { text } = req.body as { text: string };
  const updated = await reviewRepo.update(review.id, {
    ownerResponse: { text, respondedAt: new Date().toISOString() },
  });
  sendSuccess(res, { review: updated }, 'Host response saved.');
}

// --- CONVERSATIONS & MESSAGES ---
export async function listConversations(req: AuthenticatedRequest, res: Response): Promise<void> {
  const conversations = await conversationRepo.listForUser(req.user!.id);
  sendSuccess(res, { conversations }, 'Conversations retrieved.');
}

export async function startConversation(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const { listingId, recipientId } = req.body as { listingId?: string; recipientId?: string };

  const listing = listingId ? await listingRepo.findById(listingId) : null;
  const targetUserId = recipientId || listing?.ownerId;
  if (!targetUserId) {
    throw new AppError('A valid listing or recipient is required to start a conversation.', 400);
  }
  if (targetUserId === user.id) {
    throw new AppError('Cannot start a conversation with yourself.', 400);
  }

  const other = await userRepo.findById(targetUserId);
  if (!other) {
    throw new AppError('Recipient not found.', 404);
  }

  const conv = await conversationRepo.findOrCreate({
    userA: user,
    userB: other,
    listing,
  });
  sendSuccess(res, { conversation: conv }, 'Conversation ready.', 201);
}

export async function getConversationMessages(req: AuthenticatedRequest, res: Response): Promise<void> {
  const conv = await conversationRepo.findById(String(req.params.id));
  if (!conv || !conv.participantIds.includes(req.user!.id)) {
    throw new AppError('Conversation not found.', 404);
  }
  await conversationRepo.markRead(conv.id, req.user!.id);
  const messages = await conversationRepo.getMessages(conv.id);
  sendSuccess(res, { messages }, 'Messages retrieved.');
}

export async function sendMessage(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const conv = await conversationRepo.findById(String(req.params.id));
  if (!conv || !conv.participantIds.includes(user.id)) {
    throw new AppError('Conversation not found.', 404);
  }
  const { text } = req.body as { text: string };
  const message = await conversationRepo.addMessage({
    conversationId: conv.id,
    senderId: user.id,
    senderName: `${user.firstName} ${user.lastName}`,
    text,
    read: false,
  });

  // Notify other conversation participant(s)
  for (const participantId of conv.participantIds) {
    if (participantId !== user.id) {
      void notifyUser({
        userId: participantId,
        category: 'message',
        title: `New Message from ${user.firstName} ${user.lastName}`,
        message: text.length > 140 ? `${text.slice(0, 137)}...` : text,
        link: '/messages',
      });
    }
  }

  sendSuccess(res, { message }, 'Message sent.', 201);
}

// --- DASHBOARD SUMMARY ---
export async function getDashboardSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const renterBookings = await bookingRepo.list({ renterId: user.id });
  const ownerBookings = await bookingRepo.list({ ownerId: user.id });
  const ownerListings = await listingRepo.list({ ownerId: user.id, includeAllStatuses: true });
  const activeListings = ownerListings.filter((l) => l.status === 'active');

  const totalSpent = renterBookings
    .filter((b) => b.paymentStatus === 'completed')
    .reduce((sum, b) => sum + b.totalAmount, 0);

  const totalEarned = ownerBookings
    .filter((b) => b.paymentStatus === 'completed' && !['cancelled', 'declined'].includes(b.status))
    .reduce((sum, b) => sum + b.subtotal, 0);

  const pendingRequests = ownerBookings.filter((b) => b.status === 'pending').length;

  let adminStats = null;
  if (user.role === 'admin' || user.role === 'moderator') {
    const allUsers = await userRepo.listAll();
    const allListings = await listingRepo.list({ includeAllStatuses: true });
    const allBookings = await bookingRepo.list();
    const allDisputes = await disputeRepo.list();
    adminStats = {
      totalUsers: allUsers.length,
      verifiedUsers: allUsers.filter((u) => u.verificationStatus === 'verified').length,
      paidUsers: allUsers.filter((u) => u.accountType === 'paid').length,
      totalListings: allListings.filter((l) => l.status !== 'archived').length,
      totalBookings: allBookings.length,
      grossVolume: allBookings
        .filter((b) => b.paymentStatus === 'completed')
        .reduce((s, b) => s + b.totalAmount, 0),
      openDisputes: allDisputes.filter((d) => d.status === 'open' || d.status === 'under_review').length,
      recentUsers: allUsers.slice(0, 8),
    };
  }

  sendSuccess(
    res,
    {
      renterStats: {
        totalBookings: renterBookings.length,
        upcomingBookings: renterBookings.filter((b) => ['pending', 'confirmed'].includes(b.status)).length,
        completedBookings: renterBookings.filter((b) => b.status === 'completed').length,
        totalSpent,
      },
      ownerStats: {
        totalListings: ownerListings.filter((l) => l.status !== 'archived').length,
        activeListings: activeListings.length,
        pendingRequests,
        totalBookings: ownerBookings.length,
        totalEarned,
        totalViews: ownerListings.reduce((sum, l) => sum + (l.views || 0), 0),
      },
      recentRenterBookings: renterBookings.slice(0, 5),
      recentOwnerBookings: ownerBookings.slice(0, 5),
      adminStats,
    },
    'Dashboard summary retrieved.'
  );
}

// --- SUBSCRIPTIONS ---
export async function upgradeSubscription(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const { plan } = req.body as { plan: 'monthly_pkr' | 'monthly_usd' };

  const expiresAt = new Date(Date.now() + 30 * 86400000).toISOString();
  const updated = await userRepo.update(user.id, {
    accountType: 'paid',
    currency: plan === 'monthly_usd' ? 'USD' : 'PKR',
    verificationStatus: user.verificationStatus === 'not_verified' ? 'pending' : user.verificationStatus,
    subscription: {
      plan,
      status: 'active',
      expiresAt,
    },
  });

  sendSuccess(
    res,
    {
      user: updated ? sanitizeUser(updated) : sanitizeUser(user),
      message: 'Upgraded to MyRental Premium! Ads are now disabled and 30-day listings are unlocked.',
    },
    'Subscription upgraded.'
  );
}

export async function cancelSubscription(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const updated = await userRepo.update(user.id, {
    accountType: 'free',
    subscription: {
      plan: 'free',
      status: 'cancelled',
    },
  });

  sendSuccess(
    res,
    {
      user: updated ? sanitizeUser(updated) : sanitizeUser(user),
      message: 'Subscription cancelled. Your account is now on the Free tier.',
    },
    'Subscription cancelled.'
  );
}

// --- EMERGENCY CONTACTS ---
export async function listEmergencyContacts(req: AuthenticatedRequest, res: Response): Promise<void> {
  const contacts = await emergencyRepo.listByUser(req.user!.id);
  sendSuccess(res, { contacts }, 'Emergency contacts retrieved.');
}

export async function createEmergencyContact(req: AuthenticatedRequest, res: Response): Promise<void> {
  const body = req.body as {
    name: string;
    relationship: string;
    phone: string;
    email?: string;
    city: string;
    notes: string;
    isPrimary: boolean;
  };

  const contact = await emergencyRepo.create({
    userId: req.user!.id,
    name: body.name,
    relationship: body.relationship,
    phone: body.phone,
    email: body.email || '',
    city: body.city,
    isPrimary: body.isPrimary,
    notes: body.notes,
  });
  sendSuccess(res, { contact }, 'Emergency contact added.', 201);
}

export async function deleteEmergencyContact(req: AuthenticatedRequest, res: Response): Promise<void> {
  const deleted = await emergencyRepo.remove(String(req.params.id), req.user!.id);
  if (!deleted) {
    throw new AppError('Emergency contact not found.', 404);
  }
  sendSuccess(res, { ok: true }, 'Emergency contact deleted.');
}

// --- DISPUTES ---
export async function listDisputes(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const rawDisputes =
    user.role === 'admin' || user.role === 'moderator'
      ? await disputeRepo.list()
      : await disputeRepo.list({ reporterId: user.id });
  const disputes = rawDisputes.map(attachSignedEvidenceUrls);
  sendSuccess(res, { disputes }, 'Disputes retrieved.');
}

export async function createDispute(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const body = req.body as {
    bookingId?: string;
    listingId?: string;
    reason: 'damage' | 'no_show' | 'misrepresentation' | 'payment_issue' | 'safety' | 'other';
    subject: string;
    description: string;
    requestedResolution: string;
    evidenceCaption?: string;
  };

  let listingTitle: string | undefined;
  let resolvedListingId = body.listingId;
  if (body.bookingId) {
    const b = await bookingRepo.findById(body.bookingId);
    if (b) {
      listingTitle = b.listingTitle;
      resolvedListingId = resolvedListingId || b.listingId;
    }
  } else if (body.listingId) {
    const l = await listingRepo.findById(body.listingId);
    if (l) listingTitle = l.title;
  }

  const uploadedFiles = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
  const savedEvidence = await persistDisputeEvidenceFiles({
    files: uploadedFiles,
    uploadedById: user.id,
    uploadedByName: `${user.firstName} ${user.lastName}`,
    caption: body.evidenceCaption,
  });

  const dispute = await disputeRepo.create({
    bookingId: body.bookingId,
    listingId: resolvedListingId,
    listingTitle,
    reporterId: user.id,
    reporterName: `${user.firstName} ${user.lastName}`,
    reason: body.reason,
    subject: body.subject,
    description: body.description,
    requestedResolution: body.requestedResolution,
    status: 'open',
    evidence: savedEvidence,
    updates: [
      {
        author: 'MyRental Resolution Desk',
        message:
          savedEvidence.length > 0
            ? `Case received with ${savedEvidence.length} photo evidence attachment(s). A trust specialist will review within 12 hours.`
            : 'Case received. A trust specialist will review supporting details within 12 hours.',
        createdAt: new Date().toISOString(),
        evidenceIds: savedEvidence.length > 0 ? savedEvidence.map((e) => e.id) : undefined,
      },
    ],
  });

  void notifyUser({
    userId: user.id,
    category: 'dispute',
    title: `Dispute #${dispute.id} Opened`,
    message: `Your dispute "${dispute.subject}" has been logged with the MyRental Resolution Desk${
      savedEvidence.length > 0 ? ` (${savedEvidence.length} photo attachment(s))` : ''
    }. We will review within 12 hours.`,
    link: '/disputes',
  });

  const allUsers = await userRepo.listAll();
  for (const admin of allUsers.filter((u) => u.role === 'admin')) {
    if (admin.id !== user.id) {
      void notifyUser({
        userId: admin.id,
        category: 'dispute',
        title: `New Dispute #${dispute.id} Requires Review`,
        message: `${dispute.reporterName} opened a ${dispute.reason} case: "${dispute.subject}"${
          savedEvidence.length > 0 ? ` with ${savedEvidence.length} photo(s)` : ''
        }.`,
        link: '/dashboard',
      });
    }
  }

  sendSuccess(res, { dispute: attachSignedEvidenceUrls(dispute) }, 'Dispute case opened.', 201);
}

export async function respondToDispute(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const target = await disputeRepo.findById(String(req.params.id));
  if (!target) {
    throw new AppError('Dispute not found.', 404);
  }
  if (target.status === 'resolved' || target.status === 'closed') {
    throw new AppError('Cannot add responses or evidence to a closed or resolved dispute.', 400);
  }

  // Authorize reporter, linked booking counterparty (host/renter), or admin/moderator
  let isCounterparty = false;
  if (target.bookingId) {
    const booking = await bookingRepo.findById(target.bookingId);
    if (booking && (booking.ownerId === user.id || booking.renterId === user.id)) {
      isCounterparty = true;
    }
  }
  const isStaff = user.role === 'admin' || user.role === 'moderator';
  if (target.reporterId !== user.id && !isCounterparty && !isStaff) {
    throw new AppError('You do not have permission to respond to this dispute.', 403);
  }

  const { message, caption } = req.body as { message?: string; caption?: string };
  const trimmedMessage = (message || '').trim();
  const uploadedFiles = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];

  if (!trimmedMessage && uploadedFiles.length === 0) {
    throw new AppError('Provide a response message or attach at least one evidence photo.', 400);
  }

  const existingEvidence = target.evidence ?? [];
  if (existingEvidence.length + uploadedFiles.length > MAX_DISPUTE_EVIDENCE_TOTAL) {
    throw new AppError(
      `A dispute can hold at most ${MAX_DISPUTE_EVIDENCE_TOTAL} evidence photos (${existingEvidence.length} already attached).`,
      400
    );
  }

  const newEvidence = await persistDisputeEvidenceFiles({
    files: uploadedFiles,
    uploadedById: user.id,
    uploadedByName: `${user.firstName} ${user.lastName}`,
    caption: caption || (trimmedMessage ? trimmedMessage.slice(0, 120) : undefined),
  });

  const authorLabel = isStaff
    ? `${user.firstName} ${user.lastName} (Admin)`
    : `${user.firstName} ${user.lastName}`;
  const updateText =
    trimmedMessage ||
    `Attached ${newEvidence.length} photo evidence file(s)${caption ? `: ${caption}` : ''}.`;

  const updated = await disputeRepo.update(target.id, {
    status: target.status === 'open' ? 'under_review' : target.status,
    evidence: [...existingEvidence, ...newEvidence],
    updates: [
      ...target.updates,
      {
        author: authorLabel,
        message: updateText,
        createdAt: new Date().toISOString(),
        evidenceIds: newEvidence.length > 0 ? newEvidence.map((e) => e.id) : undefined,
      },
    ],
  });

  if (isStaff && target.reporterId !== user.id) {
    void notifyUser({
      userId: target.reporterId,
      category: 'dispute',
      title: `New Update on Dispute #${target.id}`,
      message: `${authorLabel} posted an update on "${target.subject}": ${updateText}`,
      link: '/disputes',
    });
  } else {
    const allUsers = await userRepo.listAll();
    for (const admin of allUsers.filter((u) => u.role === 'admin')) {
      if (admin.id !== user.id) {
        void notifyUser({
          userId: admin.id,
          category: 'dispute',
          title: `New Evidence/Response on Dispute #${target.id}`,
          message: `${authorLabel} updated "${target.subject}"${
            newEvidence.length > 0 ? ` with ${newEvidence.length} photo(s)` : ''
          }.`,
          link: '/dashboard',
        });
      }
    }
  }

  sendSuccess(
    res,
    {
      dispute: updated ? attachSignedEvidenceUrls(updated) : attachSignedEvidenceUrls(target),
      uploadedEvidence: newEvidence,
    },
    'Dispute response submitted.',
    201
  );
}

export async function serveDisputeEvidence(req: AuthenticatedRequest, res: Response): Promise<void> {
  const filename = String(req.params.filename || '');
  const exp = String(req.query.exp || '');
  const sig = String(req.query.sig || '');

  const hasValidSignature = exp && sig && verifyEvidenceSignature(filename, exp, sig);
  const isAuthenticatedStaff =
    req.user && (req.user.role === 'admin' || req.user.role === 'moderator');

  if (!hasValidSignature && !isAuthenticatedStaff) {
    throw new AppError('Unauthorized or expired evidence link.', 403);
  }

  const filePath = resolveSafeEvidencePath(filename);
  if (!filePath) {
    throw new AppError('Invalid evidence filename.', 400);
  }

  let data: Buffer;
  try {
    data = await fs.readFile(filePath);
  } catch {
    throw new AppError('Evidence image not found.', 404);
  }

  res.setHeader('Content-Type', mimeForEvidenceFilename(filename));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.status(200).send(data);
}

export async function resolveDispute(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const target = await disputeRepo.findById(String(req.params.id));
  if (!target) {
    throw new AppError('Dispute not found.', 404);
  }
  const { note } = req.body as { note: string };
  const updated = await disputeRepo.update(target.id, {
    status: 'resolved',
    updates: [
      ...target.updates,
      {
        author: `${user.firstName} ${user.lastName} (Admin)`,
        message: note,
        createdAt: new Date().toISOString(),
      },
    ],
  });

  await auditLogRepo.create({
    actorId: user.id,
    actorName: `${user.firstName} ${user.lastName}`,
    actorEmail: user.email,
    action: 'DISPUTE_RESOLVED',
    targetType: 'dispute',
    targetId: target.id,
    targetLabel: target.subject,
    details: note,
    requestId: req.requestId,
  });

  void notifyUser({
    userId: target.reporterId,
    category: 'dispute',
    title: `Dispute #${target.id} Resolved`,
    message: `Resolution update for "${target.subject}": ${note}`,
    link: '/disputes',
    forceEmail: true,
  });

  sendSuccess(
    res,
    { dispute: updated ? attachSignedEvidenceUrls(updated) : attachSignedEvidenceUrls(target) },
    'Dispute resolved.'
  );
}

export async function deleteDispute(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const target = await disputeRepo.findById(String(req.params.id));
  if (!target) {
    throw new AppError('Dispute not found.', 404);
  }
  if (target.reporterId !== user.id && user.role !== 'admin') {
    throw new AppError('You do not have permission to archive this dispute.', 403);
  }
  await disputeRepo.softDelete(target.id);
  sendSuccess(res, { ok: true }, 'Dispute archived and soft-deleted.');
}

// --- ADS ---
export async function getAds(req: AuthenticatedRequest, res: Response): Promise<void> {
  const show = shouldShowAds(req.user?.accountType);
  if (!show) {
    sendSuccess(res, { showAds: false, ads: [] }, 'Ads disabled for premium account.');
    return;
  }
  const ads = await adRepo.listActive();
  sendSuccess(res, { showAds: true, ads }, 'Active ads retrieved.');
}

// --- IN-APP NOTIFICATIONS ---
export async function listNotifications(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = req.user!.id;
  const [notifications, unreadCount] = await Promise.all([
    notificationRepo.listByUser(userId, 30),
    notificationRepo.countUnread(userId),
  ]);
  sendSuccess(res, { notifications, unreadCount }, 'Notifications retrieved.');
}

export async function markNotificationRead(req: AuthenticatedRequest, res: Response): Promise<void> {
  const updated = await notificationRepo.markRead(String(req.params.id), req.user!.id);
  if (!updated) {
    throw new AppError('Notification not found.', 404);
  }
  const unreadCount = await notificationRepo.countUnread(req.user!.id);
  sendSuccess(res, { notification: updated, unreadCount }, 'Notification marked as read.');
}

export async function markAllNotificationsRead(req: AuthenticatedRequest, res: Response): Promise<void> {
  await notificationRepo.markAllRead(req.user!.id);
  sendSuccess(res, { ok: true, unreadCount: 0 }, 'All notifications marked as read.');
}

// --- SUPPORT CONTACT ---
export async function submitSupportContact(req: AuthenticatedRequest, res: Response): Promise<void> {
  const body = req.body as {
    name: string;
    email: string;
    topic: string;
    bookingId?: string;
    message: string;
  };
  const ticketId = `SUP-${crypto.randomInt(100000, 999999)}`;
  logger.info('Support contact inquiry received', {
    requestId: req.requestId,
    ticketId,
    topic: body.topic,
    bookingId: body.bookingId || undefined,
  });
  await dispatchSupportEmail({
    ticketId,
    name: body.name,
    email: body.email,
    topic: body.topic,
    message: body.bookingId ? `Booking ID: ${body.bookingId}\n\n${body.message}` : body.message,
  });
  sendSuccess(
    res,
    { ticketId, receivedAt: new Date().toISOString() },
    `Support ticket ${ticketId} received. Our team responds within 12 hours.`,
    201
  );
}
