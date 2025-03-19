import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import { MulterError } from 'multer';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { sendError } from '../utils/response';
import type { RequestWithContext } from './requestContext';

interface ContextRequest extends RequestWithContext {
  user?: { id: string; role?: string };
}

export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;
  details?: unknown;

  constructor(message: string, statusCode = 400, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

/**
 * Wraps an async Express route handler so rejected promises are forwarded
 * automatically to Express's global error middleware (zero unhandled rejections).
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, `API endpoint ${req.method} ${req.originalUrl} not found.`, 404);
}

function buildErrorLogContext(req: ContextRequest, statusCode: number) {
  return {
    requestId: req.requestId || 'unknown',
    userId: req.user?.id || 'anonymous',
    userRole: req.user?.role || 'guest',
    method: req.method,
    route: req.route?.path ? `${req.baseUrl}${req.route.path}` : req.originalUrl,
    statusCode,
  };
}

export function globalErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (res.headersSent) {
    return;
  }

  const ctxReq = req as ContextRequest;

  // Known operational AppError
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, {
        ...buildErrorLogContext(ctxReq, err.statusCode),
        stack: err.stack,
      });
    } else if (err.statusCode === 401 || err.statusCode === 403) {
      logger.warn(err.message, buildErrorLogContext(ctxReq, err.statusCode));
    }
    sendError(res, err.message, err.statusCode, err.details);
    return;
  }

  // Zod input validation error
  if (err instanceof ZodError) {
    const fieldErrors = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    sendError(res, fieldErrors[0]?.message || 'Invalid request input.', 400, {
      validationErrors: fieldErrors,
    });
    return;
  }

  // Multer file upload error
  if (err instanceof MulterError) {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 5MB maximum size limit.'
        : `File upload rejected: ${err.message}`;
    sendError(res, msg, err.code === 'LIMIT_FILE_SIZE' ? 413 : 400);
    return;
  }

  // Mongoose Validation / Cast / Duplicate Key errors
  const anyErr = err as {
    name?: string;
    code?: number;
    keyValue?: Record<string, unknown>;
    errors?: Record<string, { message: string }>;
    message?: string;
    stack?: string;
  };

  if (anyErr?.name === 'ValidationError' && anyErr.errors) {
    const firstMsg = Object.values(anyErr.errors)[0]?.message || 'Database validation failed.';
    sendError(res, firstMsg, 400);
    return;
  }

  if (anyErr?.name === 'CastError') {
    sendError(res, 'Invalid resource identifier format.', 400);
    return;
  }

  if (anyErr?.code === 11000) {
    const field = anyErr.keyValue ? Object.keys(anyErr.keyValue)[0] : 'resource';
    sendError(res, `A record with this ${field} already exists.`, 409);
    return;
  }

  if (anyErr?.name === 'JsonWebTokenError' || anyErr?.name === 'TokenExpiredError') {
    sendError(res, 'Authentication token is invalid or expired.', 401);
    return;
  }

  // Unexpected internal error — log structured context server-side, never leak internals to client in production
  logger.error('Unhandled server error', {
    ...buildErrorLogContext(ctxReq, 500),
    errorName: anyErr?.name || 'Error',
    error: anyErr?.message || String(err),
    stack: anyErr?.stack,
  });

  const safeMessage = config.isProd
    ? 'An unexpected internal error occurred. Please try again later.'
    : anyErr?.message || 'Internal server error.';
  sendError(res, safeMessage, 500, { requestId: ctxReq.requestId });
}
