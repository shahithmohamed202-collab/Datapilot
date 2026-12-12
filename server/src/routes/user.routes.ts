import { Router } from 'express';
import {
  changeMyPassword,
  deleteMe,
  getMe,
  listUsers,
  updateMe,
} from '../controllers/user.controller';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from '../validators/user.validator';

const userRouter = Router();

userRouter.use(requireAuth);

userRouter.get('/me', getMe);
userRouter.patch('/me', validateRequest({ body: updateProfileSchema }), updateMe);
userRouter.patch('/me/password', validateRequest({ body: changePasswordSchema }), changeMyPassword);
userRouter.delete('/me', validateRequest({ body: deleteAccountSchema }), deleteMe);
userRouter.get('/', requireRole('admin'), listUsers);

export { userRouter };
