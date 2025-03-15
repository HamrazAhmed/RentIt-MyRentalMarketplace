import winston from 'winston';
import morgan from 'morgan';
import { config } from './env';
import type { RequestWithContext } from '../middleware/requestContext';

const { combine, timestamp, errors, json, colorize, printf } = winston.format;

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'currentpassword',
  'newpassword',
  'authorization',
  'cookie',
  'set-cookie',
  'token',
  'accesstoken',
  'refreshtoken',
  'secret',
  'mpin',
  'cardnumber',
  'cardcvc',
  'smtppass',
  'cnicnumber',
]);

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveData(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

const redactFormat = winston.format((info) => {
  const cleaned = redactSensitiveData(info) as winston.Logform.TransformableInfo;
  return cleaned;
});

const devFormat = printf(({ level, message, timestamp: ts, ...meta }) => {
  const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
  return `${ts} [${level}] ${message}${metaStr}`;
});

export const logger = winston.createLogger({
  level: config.isTest ? 'error' : config.logLevel,
  silent: config.isTest,
  defaultMeta: { service: 'myrental-api', env: config.nodeEnv },
  format: config.isProd
    ? combine(timestamp(), errors({ stack: true }), redactFormat(), json())
    : combine(
        colorize(),
        timestamp({ format: 'HH:mm:ss' }),
        errors({ stack: true }),
        redactFormat(),
        devFormat
      ),
  transports: [new winston.transports.Console()],
});

morgan.token('req-id', (req) => (req as RequestWithContext).requestId || '-');

export const httpRequestLogger = morgan(
  config.isProd
    ? ':req-id :remote-addr :method :url :status :res[content-length] - :response-time ms'
    : '[:req-id] :method :url :status :response-time ms',
  {
    skip: (req) => config.isTest || (!(req.url ?? '').startsWith('/api') && req.method === 'GET'),
    stream: {
      write: (message) => {
        logger.http(message.trim());
      },
    },
  }
);
