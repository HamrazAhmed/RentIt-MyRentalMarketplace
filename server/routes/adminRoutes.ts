import { Router } from 'express';
import {
  getAdminOverview,
  listAuditLogs,
  moderateListing,
  processAdminRefund,
  reviewUserVerification,
  suspendUser,
  triggerExpiredBookingCleanup,
} from '../controllers/adminController';
import { requireAuth, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { validateRequest } from '../middleware/validate';
import {
  adminModerateListingSchema,
  adminRefundPaymentSchema,
  adminSuspendUserSchema,
  adminVerifyUserSchema,
} from '../validators/schemas';

export const adminRoutes = Router();

// Every admin route requires an authenticated admin account
adminRoutes.use(requireAuth, requireRole('admin'));

adminRoutes.get('/overview', asyncHandler(getAdminOverview));
adminRoutes.get('/audit-logs', asyncHandler(listAuditLogs));

adminRoutes.patch(
  '/users/:id/suspend',
  validateRequest({ body: adminSuspendUserSchema }),
  asyncHandler(suspendUser)
);

adminRoutes.patch(
  '/users/:id/verification',
  validateRequest({ body: adminVerifyUserSchema }),
  asyncHandler(reviewUserVerification)
);

adminRoutes.patch(
  '/listings/:id/moderate',
  validateRequest({ body: adminModerateListingSchema }),
  asyncHandler(moderateListing)
);

adminRoutes.post(
  '/payments/:id/refund',
  validateRequest({ body: adminRefundPaymentSchema }),
  asyncHandler(processAdminRefund)
);

adminRoutes.post('/bookings/expire-stale', asyncHandler(triggerExpiredBookingCleanup));
