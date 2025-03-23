import { Router } from 'express';
import { getProfile, updatePassword, updateProfile } from '../controllers/profileController';
import { requireAuth, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { authRateLimiter } from '../middleware/rateLimit';
import { validateRequest } from '../middleware/validate';
import { changePasswordSchema, updateProfileSchema } from '../validators/schemas';

export const profileRoutes = Router();

const allAuthenticatedRoles = requireRole('renter', 'owner', 'dual_role', 'admin', 'moderator');

profileRoutes.get('/', requireAuth, allAuthenticatedRoles, asyncHandler(getProfile));
profileRoutes.put(
  '/',
  requireAuth,
  allAuthenticatedRoles,
  validateRequest({ body: updateProfileSchema }),
  asyncHandler(updateProfile)
);
profileRoutes.put(
  '/password',
  requireAuth,
  allAuthenticatedRoles,
  authRateLimiter,
  validateRequest({ body: changePasswordSchema }),
  asyncHandler(updatePassword)
);
