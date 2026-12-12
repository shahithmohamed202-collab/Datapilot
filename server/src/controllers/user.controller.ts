import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import {
  changeUserPassword,
  deleteUserAccount,
  getUserProfile,
  listUsersForAdmin,
  updateUserProfile,
} from '../services/user.service';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import { clearAuthCookies } from '../utils/jwt';
import type {
  ChangePasswordInput,
  DeleteAccountInput,
  UpdateProfileInput,
} from '../validators/user.validator';

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await getUserProfile(req.user!.sub);
  return sendSuccess(res, { user }, { message: 'Profile loaded' });
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as UpdateProfileInput;
  const user = await updateUserProfile(req.user!.sub, input);
  return sendSuccess(res, { user }, { message: 'Profile updated successfully' });
});

export const changeMyPassword = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as ChangePasswordInput;
  await changeUserPassword(req.user!.sub, input);
  clearAuthCookies(res);

  return sendSuccess(res, null, {
    statusCode: HTTP_STATUS.OK,
    message: 'Password updated. Please sign in again.',
  });
});

export const deleteMe = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as DeleteAccountInput;
  await deleteUserAccount(req.user!.sub, input);
  clearAuthCookies(res);

  return sendSuccess(res, null, {
    statusCode: HTTP_STATUS.OK,
    message: 'Account and owned datasets deleted',
  });
});

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const result = await listUsersForAdmin(page, limit);

  return sendSuccess(
    res,
    { users: result.users },
    {
      meta: {
        page,
        limit,
        total: result.total,
      },
      message: 'Users listed',
    },
  );
});
