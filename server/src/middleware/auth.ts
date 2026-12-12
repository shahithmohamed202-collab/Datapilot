import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ERROR_CODES } from '../constants/errorCodes';
import { HTTP_STATUS } from '../constants/httpStatus';
import { UserModel } from '../models/User.model';
import type { UserRole } from '../types/auth.types';
import { AppError } from '../utils/appError';
import { verifyAccessToken } from '../utils/jwt';

function extractAccessToken(req: Request): string | null {
  const cookieToken = req.cookies?.[env.ACCESS_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    return bearer.length > 0 ? bearer : null;
  }

  return null;
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token = extractAccessToken(req);

  if (!token) {
    return next(
      new AppError('Authentication required', {
        statusCode: HTTP_STATUS.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
      }),
    );
  }

  try {
    const payload = verifyAccessToken(token);
    const user = await UserModel.findById(payload.sub).select('role accountStatus email').lean();

    if (!user || user.accountStatus === 'deleted') {
      return next(
        new AppError('Account no longer exists', {
          statusCode: HTTP_STATUS.UNAUTHORIZED,
          code: ERROR_CODES.UNAUTHORIZED,
        }),
      );
    }

    if (user.accountStatus === 'suspended') {
      return next(
        new AppError('Account is suspended', {
          statusCode: HTTP_STATUS.FORBIDDEN,
          code: ERROR_CODES.ACCOUNT_SUSPENDED,
        }),
      );
    }

    req.user = {
      sub: String(user._id),
      email: user.email,
      role: user.role,
      tokenType: 'access',
    };
    return next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return next(
        new AppError('Access token expired', {
          statusCode: HTTP_STATUS.UNAUTHORIZED,
          code: ERROR_CODES.TOKEN_EXPIRED,
        }),
      );
    }

    return next(
      new AppError('Invalid authentication token', {
        statusCode: HTTP_STATUS.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
      }),
    );
  }
};

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      return next(
        new AppError('Authentication required', {
          statusCode: HTTP_STATUS.UNAUTHORIZED,
          code: ERROR_CODES.UNAUTHORIZED,
        }),
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('Insufficient permissions for this resource', {
          statusCode: HTTP_STATUS.FORBIDDEN,
          code: ERROR_CODES.FORBIDDEN,
        }),
      );
    }

    return next();
  };
}
