import bcrypt from 'bcryptjs';
import { ERROR_CODES } from '../constants/errorCodes';
import { HTTP_STATUS } from '../constants/httpStatus';
import { DatasetModel } from '../models/Dataset.model';
import { UserModel } from '../models/User.model';
import { getStorageAdapter } from '../storage';
import type { SafeUserDto } from '../types/auth.types';
import { AppError } from '../utils/appError';
import type {
  ChangePasswordInput,
  DeleteAccountInput,
  UpdateProfileInput,
} from '../validators/user.validator';

const BCRYPT_ROUNDS = 12;

export async function getUserProfile(userId: string): Promise<SafeUserDto> {
  const user = await UserModel.findById(userId);
  if (!user || user.accountStatus === 'deleted') {
    throw new AppError('User not found', {
      statusCode: HTTP_STATUS.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });
  }
  return user.toSafeDto();
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<SafeUserDto> {
  const user = await UserModel.findById(userId);
  if (!user || user.accountStatus !== 'active') {
    throw new AppError('User not found', {
      statusCode: HTTP_STATUS.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (input.name !== undefined) {
    user.name = input.name;
  }

  if (input.profile !== undefined) {
    user.profile = {
      ...user.profile,
      ...input.profile,
    };
  }

  await user.save();
  return user.toSafeDto();
}

export async function changeUserPassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<void> {
  const user = await UserModel.findById(userId).select('+passwordHash +refreshTokens');
  if (!user || user.accountStatus !== 'active') {
    throw new AppError('User not found', {
      statusCode: HTTP_STATUS.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  const valid = await user.comparePassword(input.currentPassword);
  if (!valid) {
    throw new AppError('Current password is incorrect', {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  user.passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  user.refreshTokens = [];
  await user.save();
}

export async function deleteUserAccount(
  userId: string,
  input: DeleteAccountInput,
): Promise<void> {
  const user = await UserModel.findById(userId).select('+passwordHash +refreshTokens');
  if (!user || user.accountStatus === 'deleted') {
    throw new AppError('User not found', {
      statusCode: HTTP_STATUS.NOT_FOUND,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  const valid = await user.comparePassword(input.currentPassword);
  if (!valid) {
    throw new AppError('Password confirmation failed', {
      statusCode: HTTP_STATUS.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
    });
  }

  const storage = getStorageAdapter();
  const datasets = await DatasetModel.find({ ownerId: user._id }).select('+storageKey');
  for (const dataset of datasets) {
    await storage.delete(dataset.storageKey).catch(() => undefined);
  }
  await DatasetModel.deleteMany({ ownerId: user._id });
  await UserModel.deleteOne({ _id: user._id });
}

export async function listUsersForAdmin(
  page = 1,
  limit = 20,
): Promise<{ users: SafeUserDto[]; total: number }> {
  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    UserModel.find({ accountStatus: { $ne: 'deleted' } })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    UserModel.countDocuments({ accountStatus: { $ne: 'deleted' } }),
  ]);

  return {
    users: docs.map((doc) => doc.toSafeDto()),
    total,
  };
}
