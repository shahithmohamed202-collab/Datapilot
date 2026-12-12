import type { Request, Response } from 'express';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import {
  loginUser,
  logoutSession,
  refreshSession,
  registerUser,
  requestPasswordReset,
  resendEmailVerification,
  resetPasswordWithToken,
  verifyEmailWithToken,
} from '../services/auth.service';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import { clearAuthCookies, setAuthCookies } from '../utils/jwt';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from '../validators/auth.validator';

export const register = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as RegisterInput;
  const session = await registerUser(input, req.headers['user-agent']);

  setAuthCookies(res, session.accessToken, session.refreshToken);

  return sendSuccess(
    res,
    { user: session.user },
    {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Account created successfully',
    },
  );
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as LoginInput;
  const session = await loginUser(input, req.headers['user-agent']);

  setAuthCookies(res, session.accessToken, session.refreshToken);

  return sendSuccess(
    res,
    { user: session.user },
    {
      statusCode: HTTP_STATUS.OK,
      message: 'Signed in successfully',
    },
  );
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const rawRefresh = req.cookies?.[env.REFRESH_COOKIE_NAME] as string | undefined;
  const session = await refreshSession(rawRefresh, req.headers['user-agent']);

  setAuthCookies(res, session.accessToken, session.refreshToken);

  return sendSuccess(
    res,
    { user: session.user },
    {
      statusCode: HTTP_STATUS.OK,
      message: 'Session refreshed',
    },
  );
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const rawRefresh = req.cookies?.[env.REFRESH_COOKIE_NAME] as string | undefined;
  await logoutSession(req.user?.sub, rawRefresh);
  clearAuthCookies(res);

  return sendSuccess(res, null, {
    statusCode: HTTP_STATUS.OK,
    message: 'Signed out successfully',
  });
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as ForgotPasswordInput;
  await requestPasswordReset(input);

  return sendSuccess(res, null, {
    statusCode: HTTP_STATUS.OK,
    message: 'If an account with that email exists, password reset instructions have been sent.',
  });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as ResetPasswordInput;
  await resetPasswordWithToken(input);
  clearAuthCookies(res);

  return sendSuccess(res, null, {
    statusCode: HTTP_STATUS.OK,
    message: 'Password has been reset successfully. Please sign in with your new password.',
  });
});

export const verifyEmail = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as VerifyEmailInput;
  const user = await verifyEmailWithToken(input.token);

  return sendSuccess(
    res,
    { user },
    {
      statusCode: HTTP_STATUS.OK,
      message: 'Email verified successfully',
    },
  );
});

export const resendVerification = asyncHandler(async (req: Request, res: Response) => {
  await resendEmailVerification(req.user!.sub);

  return sendSuccess(res, null, {
    statusCode: HTTP_STATUS.OK,
    message: 'Verification instructions dispatched if email is unverified',
  });
});
