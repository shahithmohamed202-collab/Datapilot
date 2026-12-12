import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { ERROR_CODES } from '../constants/errorCodes';
import { HTTP_STATUS } from '../constants/httpStatus';
import { UserModel, type UserDocument } from '../models/User.model';
import type { SafeUserDto } from '../types/auth.types';
import { AppError } from '../utils/appError';
import { generateOpaqueToken, hashTokenSha256 } from '../utils/crypto';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from '../validators/auth.validator';
import { emailService } from './email.service';

const BCRYPT_ROUNDS = 12;
const MAX_ACTIVE_REFRESH_TOKENS = 5;

export interface AuthSessionResult {
  user: SafeUserDto;
  accessToken: string;
  refreshToken: string;
}

async function issueSessionTokens(
  user: UserDocument,
  userAgent?: string,
): Promise<AuthSessionResult> {
  const accessToken = signAccessToken({
    sub: String(user._id),
    email: user.email,
    role: user.role,
  });

  const refresh = signRefreshToken({
    sub: String(user._id),
    email: user.email,
    role: user.role,
  });

  const now = new Date();
  const activeTokens = (user.refreshTokens ?? []).filter((entry) => entry.expiresAt > now);
  activeTokens.push({
    tokenHash: hashTokenSha256(refresh.token),
    expiresAt: refresh.expiresAt,
    createdAt: now,
    userAgent: userAgent?.slice(0, 200),
  });

  user.refreshTokens = activeTokens.slice(-MAX_ACTIVE_REFRESH_TOKENS);
  user.lastLoginAt = now;
  await user.save();

  return {
    user: user.toSafeDto(),
    accessToken,
    refreshToken: refresh.token,
  };
}

export async function registerUser(
  input: RegisterInput,
  userAgent?: string,
): Promise<AuthSessionResult> {
  const existing = await UserModel.findOne({ email: input.email }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists', {
      statusCode: HTTP_STATUS.CONFLICT,
      code: ERROR_CODES.CONFLICT,
    });
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const rawVerifyToken = generateOpaqueToken(32);

  const user = await UserModel.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: 'user',
    accountStatus: 'active',
    emailVerified: false,
    emailVerificationTokenHash: hashTokenSha256(rawVerifyToken),
    emailVerificationExpiresAt: new Date(
      Date.now() + env.EMAIL_VERIFY_EXPIRES_HOURS * 60 * 60 * 1000,
    ),
  });

  await emailService.sendVerificationEmail(user.email, rawVerifyToken);
  return issueSessionTokens(user, userAgent);
}

export async function loginUser(
  input: LoginInput,
  userAgent?: string,
): Promise<AuthSessionResult> {
  const user = await UserModel.findOne({ email: input.email }).select(
    '+passwordHash +refreshTokens',
  );

  if (!user || user.accountStatus === 'deleted') {
    throw new AppError('Invalid email or password', {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  if (user.accountStatus === 'suspended') {
    throw new AppError('Account is suspended. Please contact support.', {
      statusCode: HTTP_STATUS.FORBIDDEN,
      code: ERROR_CODES.ACCOUNT_SUSPENDED,
    });
  }

  const passwordValid = await user.comparePassword(input.password);
  if (!passwordValid) {
    throw new AppError('Invalid email or password', {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  return issueSessionTokens(user, userAgent);
}

export async function refreshSession(
  rawRefreshToken: string | undefined,
  userAgent?: string,
): Promise<AuthSessionResult> {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is missing', {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  let payload;
  try {
    payload = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError('Invalid or expired refresh token', {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  const user = await UserModel.findById(payload.sub).select('+refreshTokens');
  if (!user || user.accountStatus !== 'active') {
    throw new AppError('Account unavailable', {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  const incomingHash = hashTokenSha256(rawRefreshToken);
  const now = new Date();
  const matchedIndex = (user.refreshTokens ?? []).findIndex(
    (item) => item.tokenHash === incomingHash && item.expiresAt > now,
  );

  if (matchedIndex === -1) {
    // Reuse or revoked refresh token detected: invalidate all active refresh sessions
    user.refreshTokens = [];
    await user.save();
    throw new AppError('Refresh token revoked or reused. Please sign in again.', {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  // Rotate out the consumed refresh token before issuing a fresh pair
  user.refreshTokens.splice(matchedIndex, 1);
  return issueSessionTokens(user, userAgent);
}

export async function logoutSession(
  userId: string | undefined,
  rawRefreshToken: string | undefined,
): Promise<void> {
  if (!userId && !rawRefreshToken) return;

  let targetUserId = userId;
  if (!targetUserId && rawRefreshToken) {
    try {
      targetUserId = verifyRefreshToken(rawRefreshToken).sub;
    } catch {
      return;
    }
  }

  if (!targetUserId) return;

  const user = await UserModel.findById(targetUserId).select('+refreshTokens');
  if (!user) return;

  if (rawRefreshToken) {
    const targetHash = hashTokenSha256(rawRefreshToken);
    user.refreshTokens = (user.refreshTokens ?? []).filter(
      (item) => item.tokenHash !== targetHash,
    );
  } else {
    user.refreshTokens = [];
  }

  await user.save();
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<void> {
  const user = await UserModel.findOne({ email: input.email }).select(
    '+passwordResetTokenHash +passwordResetExpiresAt',
  );

  if (!user || user.accountStatus !== 'active') {
    return;
  }

  const rawToken = generateOpaqueToken(32);
  user.passwordResetTokenHash = hashTokenSha256(rawToken);
  user.passwordResetExpiresAt = new Date(
    Date.now() + env.PASSWORD_RESET_EXPIRES_MINUTES * 60 * 1000,
  );
  await user.save();

  await emailService.sendPasswordResetEmail(user.email, rawToken);
}

export async function resetPasswordWithToken(input: ResetPasswordInput): Promise<void> {
  const tokenHash = hashTokenSha256(input.token);
  const now = new Date();

  const user = await UserModel.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: now },
  }).select('+passwordHash +passwordResetTokenHash +passwordResetExpiresAt +refreshTokens');

  if (!user || user.accountStatus !== 'active') {
    throw new AppError('Password reset token is invalid or has expired', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  user.passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  user.refreshTokens = [];
  await user.save();
}

export async function verifyEmailWithToken(rawToken: string): Promise<SafeUserDto> {
  const tokenHash = hashTokenSha256(rawToken);
  const now = new Date();

  const user = await UserModel.findOne({
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpiresAt: { $gt: now },
  }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');

  if (!user || user.accountStatus !== 'active') {
    throw new AppError('Email verification token is invalid or has expired', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  user.emailVerified = true;
  user.emailVerificationTokenHash = null;
  user.emailVerificationExpiresAt = null;
  await user.save();

  return user.toSafeDto();
}

export async function resendEmailVerification(userId: string): Promise<void> {
  const user = await UserModel.findById(userId).select(
    '+emailVerificationTokenHash +emailVerificationExpiresAt',
  );
  if (!user || user.accountStatus !== 'active') {
    throw new AppError('User account not found', {
      statusCode: HTTP_STATUS.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (user.emailVerified) {
    return;
  }

  const rawToken = generateOpaqueToken(32);
  user.emailVerificationTokenHash = hashTokenSha256(rawToken);
  user.emailVerificationExpiresAt = new Date(
    Date.now() + env.EMAIL_VERIFY_EXPIRES_HOURS * 60 * 60 * 1000,
  );
  await user.save();

  await emailService.sendVerificationEmail(user.email, rawToken);
}
