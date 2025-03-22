import { Router } from 'express';
import {
  enableHosting,
  getCurrentUser,
  login,
  logout,
  refreshSession,
  register,
  switchRole,
  verifyStep,
} from '../controllers/authController';
import { optionalAuth, requireAuth, requireRole, verifyCookieOrigin } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { authRateLimiter } from '../middleware/rateLimit';
import { validateRequest } from '../middleware/validate';
import {
  loginSchema,
  registerSchema,
  switchRoleSchema,
  verifyStepSchema,
} from '../validators/schemas';

export const authRoutes = Router();

authRoutes.post('/register', authRateLimiter, validateRequest({ body: registerSchema }), asyncHandler(register));
authRoutes.post('/login', authRateLimiter, validateRequest({ body: loginSchema }), asyncHandler(login));
authRoutes.post('/refresh', authRateLimiter, verifyCookieOrigin, asyncHandler(refreshSession));
authRoutes.post('/logout', verifyCookieOrigin, asyncHandler(logout));
authRoutes.get('/me', optionalAuth, asyncHandler(getCurrentUser));

authRoutes.post(
  '/switch-role',
  requireAuth,
  requireRole('renter', 'owner', 'dual_role', 'admin', 'moderator'),
  validateRequest({ body: switchRoleSchema }),
  asyncHandler(switchRole)
);

authRoutes.post(
  '/enable-hosting',
  requireAuth,
  requireRole('renter', 'owner', 'dual_role', 'admin', 'moderator'),
  asyncHandler(enableHosting)
);

authRoutes.post(
  '/verify-step',
  requireAuth,
  requireRole('renter', 'owner', 'dual_role', 'admin', 'moderator'),
  validateRequest({ body: verifyStepSchema }),
  asyncHandler(verifyStep)
);
