import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface RequestWithContext extends Request {
  requestId?: string;
}

const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Attaches a unique correlation ID to every incoming HTTP request and echoes it
 * back via `X-Request-Id` so structured logs and client error reports match 1:1.
 */
export function requestContextMiddleware(
  req: RequestWithContext,
  res: Response,
  next: NextFunction
): void {
  const incoming = req.headers['x-request-id'];
  const sanitizedIncoming =
    typeof incoming === 'string' && VALID_REQUEST_ID.test(incoming.trim())
      ? incoming.trim()
      : null;

  const requestId = sanitizedIncoming || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}
