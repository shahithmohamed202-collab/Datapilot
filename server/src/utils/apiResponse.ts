import type { Response } from 'express';
import { HTTP_STATUS, type HttpStatusCode } from '../constants/httpStatus';

export interface ApiSuccessBody<T> {
  success: true;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
  correlationId?: string;
  timestamp: string;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  correlationId?: string;
  timestamp: string;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  options: {
    statusCode?: HttpStatusCode;
    message?: string;
    meta?: Record<string, unknown>;
  } = {},
): Response<ApiSuccessBody<T>> {
  const { statusCode = HTTP_STATUS.OK, message = 'Request successful', meta } = options;
  const correlationId =
    typeof res.locals?.correlationId === 'string' ? res.locals.correlationId : undefined;

  const body: ApiSuccessBody<T> = {
    success: true,
    message,
    data,
    ...(meta !== undefined ? { meta } : {}),
    ...(correlationId ? { correlationId } : {}),
    timestamp: new Date().toISOString(),
  };

  return res.status(statusCode).json(body);
}

export function sendError(
  res: Response,
  options: {
    statusCode?: HttpStatusCode;
    code: string;
    message: string;
    details?: unknown;
  },
): Response<ApiErrorBody> {
  const { statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR, code, message, details } = options;
  const correlationId =
    typeof res.locals?.correlationId === 'string' ? res.locals.correlationId : undefined;

  const body: ApiErrorBody = {
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
    ...(correlationId ? { correlationId } : {}),
    timestamp: new Date().toISOString(),
  };

  return res.status(statusCode).json(body);
}
