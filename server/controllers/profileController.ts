import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { config } from '../config/env';
import { sanitizeUser, userRepo } from '../db/store';
import type { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendSuccess } from '../utils/response';
import { setRefreshCookie, signAccessToken, signRefreshToken } from '../utils/tokens';

export async function getProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  sendSuccess(res, { user: sanitizeUser(req.user!) }, 'Profile retrieved.');
}

export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const body = req.body as {
    firstName?: string;
    lastName?: string;
    phone?: string;
    city?: string;
    bio?: string;
    language?: 'en' | 'ur';
    currency?: 'PKR' | 'USD';
    notifications?: {
      bookingUpdates: boolean;
      messages: boolean;
      promotions: boolean;
      securityAlerts: boolean;
    };
  };

  const patch: Record<string, unknown> = {};
  if (body.firstName !== undefined) patch.firstName = body.firstName;
  if (body.lastName !== undefined) patch.lastName = body.lastName;
  if (body.phone !== undefined) patch.phone = body.phone;
  if (body.city !== undefined) patch.city = body.city;
  if (body.bio !== undefined) patch.bio = body.bio;
  if (body.language !== undefined) patch.language = body.language;
  if (body.currency !== undefined) patch.currency = body.currency;
  if (body.notifications !== undefined) patch.notifications = body.notifications;

  const updated = await userRepo.update(user.id, patch);
  sendSuccess(
    res,
    { user: updated ? sanitizeUser(updated) : sanitizeUser(user) },
    'Profile updated successfully.'
  );
}

export async function updatePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const { currentPassword, newPassword } = req.body as {
    currentPassword: string;
    newPassword: string;
  };

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError('Current password is incorrect.', 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, config.bcryptSaltRounds);
  await userRepo.update(user.id, { passwordHash });

  // Revoke all old refresh sessions and issue a fresh token pair
  await userRepo.revokeAllRefreshTokens(user.id);
  const accessToken = signAccessToken(user.id, user.role);
  const refresh = signRefreshToken(user.id);
  await userRepo.addRefreshTokenHash(user.id, refresh.tokenHash);
  setRefreshCookie(res, refresh.token);

  sendSuccess(
    res,
    { ok: true, accessToken, token: accessToken },
    'Password updated and active sessions rotated.'
  );
}
