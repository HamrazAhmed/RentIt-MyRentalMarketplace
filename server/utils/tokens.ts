import crypto from 'node:crypto';
import type { Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { config } from '../config/env';
import type { UserRole } from '../../shared/types';

export const REFRESH_COOKIE_NAME = 'myrental_refresh_token';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

export function signAccessToken(userId: string, role: UserRole): string {
  const payload: AccessTokenPayload = { sub: userId, role, type: 'access' };
  const opts: SignOptions = { expiresIn: config.jwtAccessTtl as SignOptions['expiresIn'] };
  return jwt.sign(payload, config.jwtAccessSecret, opts);
}

export function signRefreshToken(userId: string): { token: string; jti: string; tokenHash: string } {
  const jti = crypto.randomUUID();
  const payload: RefreshTokenPayload = { sub: userId, jti, type: 'refresh' };
  const opts: SignOptions = { expiresIn: config.jwtRefreshTtl as SignOptions['expiresIn'] };
  const token = jwt.sign(payload, config.jwtRefreshSecret, opts);
  const tokenHash = hashToken(token);
  return { token, jti, tokenHash };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, config.jwtAccessSecret) as AccessTokenPayload;
  if (decoded.type !== 'access' || !decoded.sub) {
    throw new Error('Invalid access token');
  }
  return decoded;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, config.jwtRefreshSecret) as RefreshTokenPayload;
  if (decoded.type !== 'refresh' || !decoded.sub || !decoded.jti) {
    throw new Error('Invalid refresh token');
  }
  return decoded;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function setRefreshCookie(res: Response, refreshToken: string): void {
  // Use HttpOnly + Secure + SameSite=None + Partitioned in production (iframe safe); Lax over HTTP in local dev
  const cookieOptions = config.isProd
    ? {
        httpOnly: true,
        secure: true,
        sameSite: 'none' as const,
        partitioned: true,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: '/api/v1/auth',
      }
    : {
        httpOnly: true,
        secure: false,
        sameSite: 'lax' as const,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: '/api/v1/auth',
      };

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, cookieOptions);
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: config.isProd ? 'none' : 'lax',
    ...(config.isProd ? { partitioned: true } : {}),
    path: '/api/v1/auth',
  });
}
