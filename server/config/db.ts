import mongoose from 'mongoose';
import { config } from './env';
import { logger } from './logger';

let mongoConnected = false;

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function connectDatabase(maxRetries = 3): Promise<{ mode: 'mongodb' | 'memory' }> {
  if (!config.mongodbUri) {
    logger.info('MONGODB_URI not configured; running with seeded in-memory store.');
    mongoConnected = false;
    return { mode: 'memory' };
  }

  mongoose.connection.removeAllListeners('disconnected');
  mongoose.connection.removeAllListeners('error');

  mongoose.connection.on('disconnected', () => {
    mongoConnected = false;
    logger.warn('MongoDB disconnected.');
  });

  mongoose.connection.on('error', (err) => {
    mongoConnected = false;
    logger.error('MongoDB connection error', { error: err instanceof Error ? err.message : String(err) });
  });

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await mongoose.connect(config.mongodbUri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 20,
      });
      mongoConnected = true;
      logger.info('Connected to MongoDB via Mongoose', { attempt });
      return { mode: 'mongodb' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn(`MongoDB connection attempt ${attempt}/${maxRetries} failed`, { error: msg });
      if (attempt < maxRetries) {
        const backoffMs = 500 * Math.pow(2, attempt - 1);
        await sleep(backoffMs);
      }
    }
  }

  if (config.isProd) {
    throw new Error('Unable to connect to MongoDB after maximum retry attempts.');
  }

  logger.warn('Falling back to seeded in-memory store after MongoDB retries failed.');
  mongoConnected = false;
  return { mode: 'memory' };
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    mongoConnected = false;
    logger.info('MongoDB connection closed cleanly.');
  }
}

export interface DatabaseHealthStatus {
  mode: 'mongodb' | 'in-memory';
  connected: boolean;
  healthy: boolean;
  latencyMs?: number;
  error?: string;
}

export async function checkDatabaseHealth(): Promise<DatabaseHealthStatus> {
  if (!config.mongodbUri) {
    return {
      mode: 'in-memory',
      connected: true,
      healthy: !config.isProd,
      latencyMs: 0,
    };
  }

  if (!isMongoConnected() || !mongoose.connection.db) {
    return {
      mode: 'mongodb',
      connected: false,
      healthy: false,
      error: 'MongoDB client is not connected.',
    };
  }

  const startedAt = Date.now();
  try {
    await mongoose.connection.db.admin().ping();
    return {
      mode: 'mongodb',
      connected: true,
      healthy: true,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      mode: 'mongodb',
      connected: false,
      healthy: false,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'Database ping failed.',
    };
  }
}

