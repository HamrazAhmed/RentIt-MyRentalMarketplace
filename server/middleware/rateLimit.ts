import rateLimit from 'express-rate-limit';
import { config } from '../config/env';

function buildLimiter(opts: { windowMs: number; max: number; message: string }) {
  return rateLimit({
    windowMs: opts.windowMs,
    max: opts.max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      data: null,
      message: opts.message,
      error: opts.message,
    },
  });
}

// Strict brute-force protection for authentication endpoints (tighter in production)
export const authRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: config.isTest ? 100 : config.isProd ? 15 : 60,
  message: 'Too many authentication attempts. Please wait 15 minutes and try again.',
});

// Payment checkout & webhook protection (tighter in production)
export const paymentRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: config.isTest ? 100 : config.isProd ? 20 : 60,
  message: 'Too many payment requests. Please wait before retrying.',
});

// General API protection (environment-aware)
export const apiRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: config.isTest ? 2000 : config.isProd ? 250 : 800,
  message: 'Rate limit exceeded. Please slow down your requests.',
});
