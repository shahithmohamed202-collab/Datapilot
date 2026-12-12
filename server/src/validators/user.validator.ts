import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
    profile: z
      .object({
        title: z.string().trim().max(100).optional(),
        organization: z.string().trim().max(120).optional(),
        bio: z.string().trim().max(500).optional(),
        timezone: z.string().trim().max(64).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'New password must include at least one letter')
      .regex(/\d/, 'New password must include at least one number'),
  })
  .strict();

export const deleteAccountSchema = z
  .object({
    currentPassword: z.string().min(1, 'Password confirmation is required to delete account'),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
