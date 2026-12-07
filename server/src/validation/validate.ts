import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';

export interface ValidationErrorResponse {
  ok: false;
  code: 'VALIDATION_ERROR';
  error: string;
  details: ReturnType<z.ZodError['flatten']>;
}

export function formatZodError(err: z.ZodError, fallbackMessage = 'Geçersiz istek verisi.'): ValidationErrorResponse {
  const details = err.flatten();
  const firstIssue = err.issues[0];
  const pathPrefix = firstIssue && firstIssue.path.length > 0 ? `${firstIssue.path.join('.')}: ` : '';
  const error = firstIssue?.message ? `${pathPrefix}${firstIssue.message}` : fallbackMessage;
  return {
    ok: false,
    code: 'VALIDATION_ERROR',
    error,
    details,
  };
}

export function parseWithZod<T extends z.ZodTypeAny>(
  schema: T,
  payload: unknown
): { ok: true; data: z.infer<T> } | { ok: false; response: ValidationErrorResponse } {
  const parsed = schema.safeParse(payload);
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }
  return { ok: false, response: formatZodError(parsed.error) };
}

export function validateBody<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = parseWithZod(schema, req.body);
    if (!result.ok) {
      res.status(400).json(result.response);
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = parseWithZod(schema, req.query);
    if (!result.ok) {
      res.status(400).json(result.response);
      return;
    }
    req.query = result.data as Request['query'];
    next();
  };
}

export function validateParams<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = parseWithZod(schema, req.params);
    if (!result.ok) {
      res.status(400).json(result.response);
      return;
    }
    req.params = result.data as Request['params'];
    next();
  };
}

export function validateSocketPayload<T extends z.ZodTypeAny>(
  schema: T,
  payload: unknown,
  ack?: (res: unknown) => void,
  emitError?: (err: ValidationErrorResponse) => void
): z.infer<T> | null {
  const result = parseWithZod(schema, payload);
  if (result.ok) {
    return result.data;
  }
  if (typeof ack === 'function') {
    ack({ ...result.response, success: false });
  }
  if (typeof emitError === 'function') {
    emitError(result.response);
  }
  return null;
}
