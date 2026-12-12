import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { ERROR_CODES } from '../constants/errorCodes';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/appError';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string' && !env.ALLOWED_ORIGINS.includes(origin)) {
    return next(
      new AppError('Cross-origin state-changing request rejected', {
        statusCode: HTTP_STATUS.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
      }),
    );
  }

  const referer = req.headers.referer;
  if (!origin && typeof referer === 'string') {
    try {
      const refererOrigin = new URL(referer).origin;
      if (!env.ALLOWED_ORIGINS.includes(refererOrigin)) {
        return next(
          new AppError('Untrusted request referer rejected', {
            statusCode: HTTP_STATUS.FORBIDDEN,
            code: ERROR_CODES.FORBIDDEN,
          }),
        );
      }
    } catch {
      return next(
        new AppError('Malformed referer header', {
          statusCode: HTTP_STATUS.FORBIDDEN,
          code: ERROR_CODES.FORBIDDEN,
        }),
      );
    }
  }

  return next();
};
