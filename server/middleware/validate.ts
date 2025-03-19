import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodTypeAny } from 'zod';

export interface ValidatedRequest extends Request {
  validated?: {
    body?: unknown;
    query?: unknown;
    params?: unknown;
  };
}

/**
 * Validates and strips unknown fields from request body, query, and/or params using Zod.
 * Controllers consume `req.body` / `req.query` / `req.params` only after this gate passes.
 */
export function validateRequest(schemas: {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}): RequestHandler {
  return (req: ValidatedRequest, _res: Response, next: NextFunction) => {
    try {
      req.validated = {};
      if (schemas.body) {
        const parsedBody = schemas.body.parse(req.body);
        req.body = parsedBody;
        req.validated.body = parsedBody;
      }
      if (schemas.query) {
        const parsedQuery = schemas.query.parse(req.query);
        req.validated.query = parsedQuery;
      }
      if (schemas.params) {
        const parsedParams = schemas.params.parse(req.params);
        req.validated.params = parsedParams;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
