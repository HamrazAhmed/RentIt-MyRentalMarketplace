import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { config } from './config/env';
import { httpRequestLogger } from './config/logger';
import {
  AppError,
  globalErrorHandler,
  notFoundHandler,
} from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimit';
import { requestContextMiddleware } from './middleware/requestContext';
import { noSqlSanitizer } from './middleware/sanitize';
import { v1Router } from './routes/v1';
import type { RawBodyRequest } from './controllers/paymentsController';

export interface CreateAppOptions {
  /**
   * When true (e.g. API-only or Supertest mode), attaches 404 & global error handlers immediately.
   * When false (dev/prod full-stack mode in server.ts), server.ts mounts Vite/SPA static routes first
   * and attaches globalErrorHandler as the very final layer.
   */
  attachErrorHandlers?: boolean;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const { attachErrorHandlers = true } = options;
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // 0. Request correlation ID for structured logs & incident tracing
  app.use(requestContextMiddleware);

  // 1. Security HTTP headers via Helmet
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  // 2. Strict CORS allowlist (never '*')
  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      if (!origin) {
        callback(null, { origin: true, credentials: true });
        return;
      }

      const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host) as string | undefined;
      let isSameHost = false;
      if (hostHeader) {
        try {
          isSameHost = new URL(origin).host === hostHeader;
        } catch {
          isSameHost = false;
        }
      }

      if (config.corsAllowedOrigins.includes(origin) || isSameHost) {
        callback(null, {
          origin: true,
          credentials: true,
          methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
          allowedHeaders: [
            'Content-Type',
            'Authorization',
            'Idempotency-Key',
            'X-Requested-With',
            'X-Request-Id',
            'X-Webhook-Signature',
          ],
          exposedHeaders: ['X-Request-Id'],
        });
        return;
      }

      callback(new AppError('Origin is not permitted by CORS policy.', 403));
    })
  );

  // 3. Request body parsing with strict size limits + rawBody capture for HMAC webhook verification
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ limit: '1mb', extended: true }));
  app.use(cookieParser());

  // 4. Structured HTTP request logging (Morgan -> Winston)
  app.use(httpRequestLogger);

  // 5. NoSQL injection & prototype pollution sanitization on body, query, params
  app.use(noSqlSanitizer);

  // 6. General API rate limiting & versioned REST API (/api/v1)
  app.use('/api/v1', apiRateLimiter, v1Router);

  // Explicit 404 JSON envelope for unknown API routes
  app.use('/api', notFoundHandler);

  if (attachErrorHandlers) {
    app.use(notFoundHandler);
    app.use(globalErrorHandler);
  }

  return app;
}
