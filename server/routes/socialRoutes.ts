import { Router } from 'express';
import {
  cancelSubscription,
  createDispute,
  createEmergencyContact,
  createReview,
  deleteDispute,
  deleteEmergencyContact,
  getAds,
  getConversationMessages,
  getDashboardSummary,
  listConversations,
  listDisputes,
  listEmergencyContacts,
  listListingReviews,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  resolveDispute,
  respondToDispute,
  respondToReview,
  sendMessage,
  serveDisputeEvidence,
  startConversation,
  submitSupportContact,
  upgradeSubscription,
} from '../controllers/socialController';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { optionalDisputeEvidenceMultipart } from '../middleware/upload';
import { validateRequest } from '../middleware/validate';
import {
  createConversationSchema,
  createDisputeSchema,
  createEmergencyContactSchema,
  createReviewSchema,
  resolveDisputeSchema,
  respondDisputeSchema,
  respondReviewSchema,
  sendMessageSchema,
  supportContactSchema,
  upgradeSubscriptionSchema,
} from '../validators/schemas';

const allUserRoles = requireRole('renter', 'owner', 'dual_role', 'admin', 'moderator');

export const reviewRoutes = Router();
reviewRoutes.get('/listing/:listingId', asyncHandler(listListingReviews));
reviewRoutes.post(
  '/',
  requireAuth,
  allUserRoles,
  validateRequest({ body: createReviewSchema }),
  asyncHandler(createReview)
);
reviewRoutes.post(
  '/:id/respond',
  requireAuth,
  requireRole('owner', 'dual_role', 'admin'),
  validateRequest({ body: respondReviewSchema }),
  asyncHandler(respondToReview)
);

export const conversationRoutes = Router();
conversationRoutes.get('/', requireAuth, allUserRoles, asyncHandler(listConversations));
conversationRoutes.post(
  '/',
  requireAuth,
  allUserRoles,
  validateRequest({ body: createConversationSchema }),
  asyncHandler(startConversation)
);
conversationRoutes.get('/:id/messages', requireAuth, allUserRoles, asyncHandler(getConversationMessages));
conversationRoutes.post(
  '/:id/messages',
  requireAuth,
  allUserRoles,
  validateRequest({ body: sendMessageSchema }),
  asyncHandler(sendMessage)
);

export const dashboardRoutes = Router();
dashboardRoutes.get('/summary', requireAuth, allUserRoles, asyncHandler(getDashboardSummary));

export const subscriptionRoutes = Router();
subscriptionRoutes.post(
  '/upgrade',
  requireAuth,
  allUserRoles,
  validateRequest({ body: upgradeSubscriptionSchema }),
  asyncHandler(upgradeSubscription)
);
subscriptionRoutes.post('/cancel', requireAuth, allUserRoles, asyncHandler(cancelSubscription));

export const emergencyRoutes = Router();
emergencyRoutes.get('/', requireAuth, allUserRoles, asyncHandler(listEmergencyContacts));
emergencyRoutes.post(
  '/',
  requireAuth,
  allUserRoles,
  validateRequest({ body: createEmergencyContactSchema }),
  asyncHandler(createEmergencyContact)
);
emergencyRoutes.delete('/:id', requireAuth, allUserRoles, asyncHandler(deleteEmergencyContact));

export const disputeRoutes = Router();
disputeRoutes.get('/evidence/:filename', optionalAuth, asyncHandler(serveDisputeEvidence));
disputeRoutes.get('/', requireAuth, allUserRoles, asyncHandler(listDisputes));
disputeRoutes.post(
  '/',
  requireAuth,
  allUserRoles,
  optionalDisputeEvidenceMultipart,
  validateRequest({ body: createDisputeSchema }),
  asyncHandler(createDispute)
);
disputeRoutes.post(
  '/:id/respond',
  requireAuth,
  allUserRoles,
  optionalDisputeEvidenceMultipart,
  validateRequest({ body: respondDisputeSchema }),
  asyncHandler(respondToDispute)
);
disputeRoutes.patch(
  '/:id/resolve',
  requireAuth,
  requireRole('admin', 'moderator'),
  validateRequest({ body: resolveDisputeSchema }),
  asyncHandler(resolveDispute)
);
disputeRoutes.delete('/:id', requireAuth, allUserRoles, asyncHandler(deleteDispute));

export const adRoutes = Router();
adRoutes.get('/', optionalAuth, asyncHandler(getAds));

export const notificationRoutes = Router();
notificationRoutes.get('/', requireAuth, allUserRoles, asyncHandler(listNotifications));
notificationRoutes.patch('/read-all', requireAuth, allUserRoles, asyncHandler(markAllNotificationsRead));
notificationRoutes.patch('/:id/read', requireAuth, allUserRoles, asyncHandler(markNotificationRead));

export const supportRoutes = Router();
supportRoutes.post(
  '/contact',
  optionalAuth,
  validateRequest({ body: supportContactSchema }),
  asyncHandler(submitSupportContact)
);
