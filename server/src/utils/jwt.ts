import crypto from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import type { AuthTokenPayload, UserRole } from '../types/auth.types';

export function signAccessToken(payload: Omit<AuthTokenPayload, 'tokenType'>): string {
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign({ ...payload, tokenType: 'access' }, env.JWT_SECRET, options);
}

export function signRefreshToken(payload: Omit<AuthTokenPayload, 'tokenType' | 'jti'>): {
  token: string;
  jti: string;
  expiresAt: Date;
} {
  const jti = crypto.randomUUID();
  const options: SignOptions = {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  };
  const token = jwt.sign(
    { ...payload, tokenType: 'refresh', jti },
    env.JWT_REFRESH_SECRET,
    options,
  );

  const decoded = jwt.decode(token) as { exp?: number } | null;
  const expiresAt = decoded?.exp
    ? new Date(decoded.exp * 1000)
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  return { token, jti, expiresAt };
}

function parseTokenPayload(decoded: string | jwt.JwtPayload, expectedType: 'access' | 'refresh'): AuthTokenPayload {
  if (
    typeof decoded === 'string' ||
    !decoded.sub ||
    !decoded.email ||
    !decoded.role ||
    decoded.tokenType !== expectedType
  ) {
    throw new Error('Invalid token payload');
  }

  const role: UserRole = decoded.role === 'admin' ? 'admin' : 'user';
  return {
    sub: String(decoded.sub),
    email: String(decoded.email),
    role,
    tokenType: expectedType,
    jti: decoded.jti ? String(decoded.jti) : undefined,
  };
}

export function verifyAccessToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  return parseTokenPayload(decoded, 'access');
}

export function verifyRefreshToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
  return parseTokenPayload(decoded, 'refresh');
}

export function getAccessCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 15 * 60 * 1000,
  };
}

export function getRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: `${env.API_PREFIX}/auth`,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  res.cookie(env.ACCESS_COOKIE_NAME, accessToken, getAccessCookieOptions());
  res.cookie(env.REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(env.ACCESS_COOKIE_NAME, { ...getAccessCookieOptions(), maxAge: undefined });
  res.clearCookie(env.REFRESH_COOKIE_NAME, { ...getRefreshCookieOptions(), maxAge: undefined });
}
