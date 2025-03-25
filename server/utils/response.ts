import type { Response } from 'express';

export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
}

export interface ApiEnvelope<T = unknown> {
  success: boolean;
  data: T | null;
  message: string;
  error: string | null;
  meta?: ApiMeta;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'OK',
  statusCode = 200,
  meta?: ApiMeta
): Response {
  const payload: ApiEnvelope<T> = {
    success: true,
    data,
    message,
    error: null,
    ...(meta ? { meta } : {}),
  };
  return res.status(statusCode).json(payload);
}

export function sendError(
  res: Response,
  error: string,
  statusCode = 400,
  details?: unknown
): Response {
  const payload: ApiEnvelope<unknown> = {
    success: false,
    data: details ?? null,
    message: error,
    error,
  };
  return res.status(statusCode).json(payload);
}
