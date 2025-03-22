import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { listingRepo, sanitizeUser, userRepo } from '../db/store';
import type { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { notifyUser } from '../services/notificationService';
import { sendSuccess } from '../utils/response';
import {
  clearRefreshCookie,
  hashToken,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/tokens';
import type { AccountType, ActiveRole, UserRole } from '../../shared/types';

export async function register(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { firstName, lastName, email, phone, password, role, accountType, city } = req.body as {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    accountType: AccountType;
    city: string;
  };

  const existing = await userRepo.findByEmail(email);
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptSaltRounds);
  const activeRole: ActiveRole = role === 'owner' ? 'owner' : 'renter';

  const created = await userRepo.create({
    firstName,
    lastName,
    email,
    phone,
    passwordHash,
    role,
    activeRole,
    accountType,
    verificationStatus: 'pending',
    verificationSteps: { email: true, phone: false, idCard: false, biometric: false, face: false },
    city,
    bio: '',
    language: 'en',
    currency: 'PKR',
    notifications: {
      bookingUpdates: true,
      messages: true,
      promotions: accountType === 'free',
      securityAlerts: true,
    },
    subscription:
      accountType === 'paid'
        ? {
            plan: 'monthly_pkr',
            status: 'active',
            expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
          }
        : { plan: 'free', status: 'active' },
  });

  const accessToken = signAccessToken(created.id, created.role);
  const refresh = signRefreshToken(created.id);
  await userRepo.addRefreshTokenHash(created.id, refresh.tokenHash);
  setRefreshCookie(res, refresh.token);

  logger.info('User registered', { userId: created.id, role: created.role });

  sendSuccess(
    res,
    { user: sanitizeUser(created), accessToken, token: accessToken },
    'Account registered successfully.',
    201
  );
}

export async function login(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { email, password } = req.body as { email: string; password: string };

  const user = await userRepo.findByEmail(email);
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new AppError('Invalid email or password.', 401);
  }
  if (user.suspended) {
    throw new AppError(
      `Account suspended${user.suspendedReason ? `: ${user.suspendedReason}` : '. Contact support@myrental.pk.'}`,
      403
    );
  }

  const accessToken = signAccessToken(user.id, user.role);
  const refresh = signRefreshToken(user.id);
  await userRepo.addRefreshTokenHash(user.id, refresh.tokenHash);
  setRefreshCookie(res, refresh.token);

  logger.info('User authenticated', { userId: user.id, role: user.role });

  sendSuccess(
    res,
    { user: sanitizeUser(user), accessToken, token: accessToken },
    'Authenticated successfully.'
  );
}

export async function refreshSession(req: AuthenticatedRequest, res: Response): Promise<void> {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (!rawRefresh) {
    throw new AppError('Refresh token cookie is missing.', 401);
  }

  let decoded: { sub: string; jti: string };
  try {
    decoded = verifyRefreshToken(rawRefresh);
  } catch {
    clearRefreshCookie(res);
    throw new AppError('Refresh token is invalid or expired.', 401);
  }

  const incomingHash = hashToken(rawRefresh);
  const isValidStored = await userRepo.hasRefreshTokenHash(decoded.sub, incomingHash);
  if (!isValidStored) {
    // Possible refresh token reuse — revoke all active sessions for safety
    await userRepo.revokeAllRefreshTokens(decoded.sub);
    clearRefreshCookie(res);
    logger.warn('Refresh token reuse or revoked token presented', { userId: decoded.sub });
    throw new AppError('Session has been revoked. Please sign in again.', 401);
  }

  const user = await userRepo.findById(decoded.sub);
  if (!user) {
    clearRefreshCookie(res);
    throw new AppError('Account no longer exists.', 401);
  }
  if (user.suspended) {
    await userRepo.revokeAllRefreshTokens(user.id);
    clearRefreshCookie(res);
    throw new AppError('Account suspended. Active sessions have been revoked.', 403);
  }

  // Rotate refresh token atomically
  await userRepo.revokeRefreshTokenHash(user.id, incomingHash);
  const nextRefresh = signRefreshToken(user.id);
  await userRepo.addRefreshTokenHash(user.id, nextRefresh.tokenHash);
  setRefreshCookie(res, nextRefresh.token);

  const accessToken = signAccessToken(user.id, user.role);
  sendSuccess(
    res,
    { user: sanitizeUser(user), accessToken, token: accessToken },
    'Access token refreshed.'
  );
}

export async function logout(req: AuthenticatedRequest, res: Response): Promise<void> {
  const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (rawRefresh) {
    try {
      const decoded = verifyRefreshToken(rawRefresh);
      await userRepo.revokeRefreshTokenHash(decoded.sub, hashToken(rawRefresh));
    } catch {
      // Ignore invalid cookie on logout
    }
  }
  clearRefreshCookie(res);
  sendSuccess(res, { ok: true }, 'Signed out successfully.');
}

export async function getCurrentUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    sendSuccess(res, { user: null }, 'Guest session.');
    return;
  }
  sendSuccess(res, { user: sanitizeUser(req.user) }, 'Current user retrieved.');
}

export async function switchRole(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const { activeRole } = req.body as { activeRole: ActiveRole };

  if (activeRole === 'admin' && user.role !== 'admin') {
    throw new AppError('Only administrators can switch into Admin mode.', 403);
  }
  if (activeRole === 'owner' && user.role === 'renter') {
    throw new AppError('Your account is Renter-only. Upgrade to Dual Role to host listings.', 403);
  }

  const updated = await userRepo.update(user.id, { activeRole });
  sendSuccess(
    res,
    { user: updated ? sanitizeUser(updated) : sanitizeUser(user) },
    `Active workspace switched to ${activeRole}.`
  );
}

export async function enableHosting(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const nextRole: UserRole = user.role === 'renter' ? 'dual_role' : user.role;
  const updated = await userRepo.update(user.id, {
    role: nextRole,
    activeRole: 'owner',
  });
  const effectiveUser = updated ?? { ...user, role: nextRole, activeRole: 'owner' as ActiveRole };
  const accessToken = signAccessToken(effectiveUser.id, effectiveUser.role);

  logger.info('Host mode enabled', { userId: effectiveUser.id, role: effectiveUser.role });

  sendSuccess(
    res,
    { user: sanitizeUser(effectiveUser), accessToken, token: accessToken },
    'Host mode activated. You can now publish and manage listings.'
  );
}

export async function verifyStep(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const { step, cnicNumber } = req.body as {
    step: 'email' | 'phone' | 'idCard' | 'biometric' | 'face';
    cnicNumber?: string;
  };

  if (step === 'idCard' && !cnicNumber) {
    throw new AppError('A valid 13-digit CNIC (e.g. 35202-1234567-1) is required for ID verification.', 400);
  }

  const nextSteps = { ...user.verificationSteps, [step]: true };
  const allComplete = Object.values(nextSteps).every(Boolean);

  const updated = await userRepo.update(user.id, {
    verificationSteps: nextSteps,
    verificationStatus: allComplete ? 'verified' : 'pending',
    ...(cnicNumber ? { cnicNumber } : {}),
  });

  if (allComplete) {
    await listingRepo.updateOwnerVerified(user.id, true);
    void notifyUser({
      userId: user.id,
      category: 'verification',
      title: 'Identity Verification Approved',
      message: 'All 5 verification layers are complete. Your Verified Customer badge is now active across MyRental.',
      link: '/verification',
    });
  }

  sendSuccess(
    res,
    { user: updated ? sanitizeUser(updated) : sanitizeUser(user) },
    allComplete ? 'Identity fully verified.' : `Verification step "${step}" completed.`
  );
}
