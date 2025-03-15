import crypto from 'node:crypto';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_URL: z.string().optional().default('http://localhost:3000'),
  CORS_ALLOWED_ORIGINS: z.string().optional().default(''),
  MONGODB_URI: z.string().optional().default(''),
  JWT_ACCESS_SECRET: z.string().optional().default(''),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().optional().default(''),
  JWT_REFRESH_TTL: z.string().default('7d'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(8).max(14).default(12),
  JAZZCASH_WEBHOOK_SECRET: z.string().optional().default(''),
  EASYPAISA_WEBHOOK_SECRET: z.string().optional().default(''),
  CARD_WEBHOOK_SECRET: z.string().optional().default(''),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('info'),
  BOOKING_PAYMENT_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
  EMAIL_PROVIDER: z.enum(['smtp', 'console']).default('console'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.string().optional().default('false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default('MyRental Marketplace <no-reply@myrental.pk>'),
  SMS_PROVIDER: z.enum(['console', 'webhook']).default('console'),
  SMS_FROM: z.string().optional().default('MyRentalPK'),
});

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  isProd: boolean;
  isTest: boolean;
  port: number;
  appUrl: string;
  corsAllowedOrigins: string[];
  mongodbUri: string;
  jwtAccessSecret: string;
  jwtAccessTtl: string;
  jwtRefreshSecret: string;
  jwtRefreshTtl: string;
  bcryptSaltRounds: number;
  webhookSecrets: {
    jazzcash: string;
    easypaisa: string;
    card: string;
  };
  logLevel: string;
  bookingPaymentTtlMinutes: number;
  email: {
    provider: 'smtp' | 'console';
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    smtpUser: string;
    smtpPass: string;
    from: string;
  };
  sms: {
    provider: 'console' | 'webhook';
    from: string;
  };
}

function isPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  return !trimmed || trimmed.includes('<user>') || trimmed.includes('REPLACE_WITH') || trimmed.startsWith('MY_');
}

export function loadAndValidateConfig(rawEnv: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`[CONFIG] Invalid environment variables: ${details}`);
  }

  const env = parsed.data;
  const isProd = env.NODE_ENV === 'production';
  const isTest = env.NODE_ENV === 'test';

  // Fail fast in production if critical secrets or database URI are missing
  if (isProd) {
    const missing: string[] = [];
    if (isPlaceholder(env.MONGODB_URI)) missing.push('MONGODB_URI');
    if (env.JWT_ACCESS_SECRET.trim().length < 32) missing.push('JWT_ACCESS_SECRET (min 32 chars)');
    if (env.JWT_REFRESH_SECRET.trim().length < 32) missing.push('JWT_REFRESH_SECRET (min 32 chars)');
    if (env.JWT_ACCESS_SECRET && env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      missing.push('JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET');
    }
    if (missing.length > 0) {
      throw new Error(`[CONFIG] Missing required production configuration: ${missing.join(', ')}`);
    }
  }

  // Ephemeral runtime secrets for local dev/test when env vars are unset (never hardcoded)
  const ephemeralAccess = crypto.randomBytes(32).toString('hex');
  const ephemeralRefresh = crypto.randomBytes(32).toString('hex');
  const ephemeralWebhook = crypto.randomBytes(32).toString('hex');

  // Environment-aware CORS allowlist: localhost origins are only auto-added outside production
  const origins = new Set<string>(
    isProd ? [] : ['http://localhost:3000', 'http://127.0.0.1:3000']
  );
  if (env.APP_URL && !isPlaceholder(env.APP_URL)) {
    try {
      origins.add(new URL(env.APP_URL).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  for (const raw of env.CORS_ALLOWED_ORIGINS.split(',')) {
    const trimmed = raw.trim();
    if (trimmed && trimmed !== '*') {
      origins.add(trimmed);
    }
  }

  const smtpHost = isPlaceholder(env.SMTP_HOST) ? '' : env.SMTP_HOST.trim();
  const effectiveEmailProvider: 'smtp' | 'console' =
    smtpHost && (env.EMAIL_PROVIDER === 'smtp' || isProd) ? 'smtp' : 'console';

  return {
    nodeEnv: env.NODE_ENV,
    isProd,
    isTest,
    port: env.PORT,
    appUrl: env.APP_URL,
    corsAllowedOrigins: Array.from(origins),
    mongodbUri: isPlaceholder(env.MONGODB_URI) ? '' : env.MONGODB_URI.trim(),
    jwtAccessSecret: env.JWT_ACCESS_SECRET.trim() || ephemeralAccess,
    jwtAccessTtl: env.JWT_ACCESS_TTL,
    jwtRefreshSecret: env.JWT_REFRESH_SECRET.trim() || ephemeralRefresh,
    jwtRefreshTtl: env.JWT_REFRESH_TTL,
    bcryptSaltRounds: isTest ? 8 : env.BCRYPT_SALT_ROUNDS,
    webhookSecrets: {
      jazzcash: env.JAZZCASH_WEBHOOK_SECRET.trim() || ephemeralWebhook,
      easypaisa: env.EASYPAISA_WEBHOOK_SECRET.trim() || ephemeralWebhook,
      card: env.CARD_WEBHOOK_SECRET.trim() || ephemeralWebhook,
    },
    logLevel: env.LOG_LEVEL,
    bookingPaymentTtlMinutes: env.BOOKING_PAYMENT_TTL_MINUTES,
    email: {
      provider: effectiveEmailProvider,
      smtpHost,
      smtpPort: env.SMTP_PORT,
      smtpSecure: env.SMTP_SECURE === 'true' || env.SMTP_PORT === 465,
      smtpUser: env.SMTP_USER.trim(),
      smtpPass: env.SMTP_PASS.trim(),
      from: env.SMTP_FROM.trim(),
    },
    sms: {
      provider: env.SMS_PROVIDER,
      from: env.SMS_FROM.trim(),
    },
  };
}

export const config = loadAndValidateConfig();
