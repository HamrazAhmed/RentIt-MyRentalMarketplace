import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from './server/config/env';
import { connectDatabase, disconnectDatabase } from './server/config/db';
import { logger } from './server/config/logger';
import { createApp } from './server/app';
import { sweepExpiredBookings } from './server/controllers/bookingsController';
import { ensureSeededMongo } from './server/db/store';
import { globalErrorHandler } from './server/middleware/errorHandler';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let activeServer: ReturnType<express.Express['listen']> | null = null;
let expiryTimer: NodeJS.Timeout | null = null;
let shuttingDown = false;

async function gracefulShutdown(signal: string, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Received ${signal}; shutting down gracefully.`, { exitCode });

  if (expiryTimer) {
    clearInterval(expiryTimer);
    expiryTimer = null;
  }

  // Failsafe exit timer so a hung connection never prevents process termination
  const forceExit = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing exit.');
    process.exit(exitCode || 1);
  }, 10_000);
  forceExit.unref();

  try {
    if (activeServer) {
      await new Promise<void>((resolve) => activeServer!.close(() => resolve()));
    }
    await disconnectDatabase();
  } catch (err) {
    logger.error('Error during graceful shutdown', {
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    process.exit(exitCode);
  }
}

// Process-level safety nets so unhandled exceptions/rejections emit structured logs instead of silently crashing
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection at process level', {
    error: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception at process level; initiating graceful shutdown', {
    errorName: err.name,
    error: err.message,
    stack: err.stack,
  });
  void gracefulShutdown('uncaughtException', 1);
});

async function startServer() {
  // 1. Validate config (already loaded & validated at import time) and connect to MongoDB with retries
  const dbStatus = await connectDatabase();
  if (dbStatus.mode === 'mongodb') {
    await ensureSeededMongo();
  }

  // 2. Build hardened Express application (deferring global error handler until after SPA routes)
  const app = createApp({ attachErrorHandlers: false });

  // 3. Mount Vite dev server (development) or built React SPA bundle (production)
  if (!config.isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // 4. Global error handler MUST be the final middleware layer
  app.use(globalErrorHandler);

  activeServer = app.listen(config.port, '0.0.0.0', () => {
    logger.info(`MyRental Marketplace API & SPA listening on http://localhost:${config.port}`, {
      env: config.nodeEnv,
      dbMode: dbStatus.mode,
      apiVersion: '/api/v1',
      emailProvider: config.email.provider,
    });
  });

  // 5. Periodic cleanup of expired unpaid/failed bookings (every 5 minutes)
  expiryTimer = setInterval(() => {
    void sweepExpiredBookings().catch((err) => {
      logger.warn('Periodic booking expiry sweep failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }, 5 * 60 * 1000);
  expiryTimer.unref();

  // 6. Graceful shutdown hooks
  process.on('SIGINT', () => void gracefulShutdown('SIGINT', 0));
  process.on('SIGTERM', () => void gracefulShutdown('SIGTERM', 0));
}

startServer().catch((err) => {
  logger.error('Fatal server startup error', {
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  process.exit(1);
});
