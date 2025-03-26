import { Router } from 'express';
import {
  getPaymentByBooking,
  handlePaymentWebhook,
  processPayment,
} from '../controllers/paymentsController';
import { requireAuth, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { paymentRateLimiter } from '../middleware/rateLimit';
import { validateRequest } from '../middleware/validate';
import { paymentWebhookSchema, processPaymentSchema } from '../validators/schemas';

export const paymentRoutes = Router();

paymentRoutes.post(
  '/process',
  requireAuth,
  requireRole('renter', 'dual_role', 'owner', 'admin'),
  paymentRateLimiter,
  validateRequest({ body: processPaymentSchema }),
  asyncHandler(processPayment)
);

paymentRoutes.get(
  '/booking/:bookingId',
  requireAuth,
  requireRole('renter', 'owner', 'dual_role', 'admin'),
  asyncHandler(getPaymentByBooking)
);

// Signed gateway webhook endpoint (JazzCash / Easypaisa / Card) — authenticated by HMAC-SHA256 signature
paymentRoutes.post(
  '/webhooks/:provider',
  paymentRateLimiter,
  validateRequest({ body: paymentWebhookSchema }),
  asyncHandler(handlePaymentWebhook)
);
