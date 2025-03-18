import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { config } from '../config/env';
import { userRepo } from '../db/store';
import type { StoredUser } from '../db/seedData';
import { hasPermission, type Permission } from '../../shared/rbac';
import type { UserRole } from '../../shared/types';
import { verifyAccessToken } from '../utils/tokens';
import { AppError } from './errorHandler';

export interface AuthenticatedRequest extends Request {
  requestId?: string;
  user?: StoredUser;
  validated?: {
    body?: unknown;
    query?: unknown;
    params?: unknown;
  };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    return token || null;
  }
  return null;
}

/**
 * Verifies same-origin or allowed CORS origin / custom header on cookie-authenticated
 * mutation routes (/auth/refresh, /auth/logout) to mitigate CSRF.
 */
export function verifyCookieOrigin(req: Request, _res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (!origin) {
    // Same-origin or non-browser client (e.g. Supertest/curl)
    next();
    return;
  }
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const isAllowedOrigin = config.corsAllowedOrigins.includes(origin);
  let matchesHost = false;
  if (typeof host === 'string') {
    try {
      matchesHost = new URL(origin).host === host;
    } catch {
      matchesHost = false;
    }
  }
  if (!isAllowedOrigin && !matchesHost) {
    next(new AppError('Cross-origin cookie request blocked.', 403));
    return;
  }
  next();
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }
  try {
    const payload = verifyAccessToken(token);
    const user = await userRepo.findById(payload.sub);
    if (user && !user.suspended) {
      req.user = user;
    }
  } catch {
    // Ignore invalid/expired token on optional endpoints
  }
  next();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    next(new AppError('Authentication required. Provide a valid Bearer access token.', 401));
    return;
  }
  try {
    const payload = verifyAccessToken(token);
    const user = await userRepo.findById(payload.sub);
    if (!user) {
      next(new AppError('Account associated with this token no longer exists.', 401));
      return;
    }
    if (user.suspended) {
      next(
        new AppError(
          `Your account has been suspended${user.suspendedReason ? `: ${user.suspendedReason}` : '. Contact support@myrental.pk.'}`,
          403
        )
      );
      return;
    }
    req.user = user;
    next();
  } catch {
    next(new AppError('Access token is invalid or expired.', 401));
  }
}

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(new AppError('Authentication required.', 401));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('Forbidden: insufficient role privileges for this resource.', 403));
      return;
    }
    next();
  };
}

export function requirePermission(permission: Permission): RequestHandler {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(new AppError('Authentication required.', 401));
      return;
    }
    if (!hasPermission(req.user.role, permission)) {
      next(new AppError(`Forbidden: missing required permission (${permission}).`, 403));
      return;
    }
    next();
  };
}
