import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/design-system/toast';
import { useResetPassword } from '@/features/auth/api/useAuth';
import { AuthShell } from './AuthShell';

const resetSchema = z.object({
  token: z.string().trim().min(16, 'Valid reset token is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Include at least one letter')
    .regex(/\d/, 'Include at least one number'),
});

type ResetValues = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();
  const resetMutation = useResetPassword();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: {
      token: searchParams.get('token') ?? '',
      password: '',
    },
  });

  const onSubmit = async (values: ResetValues) => {
    setServerError(null);
    try {
      await resetMutation.mutateAsync(values);
      notify({
        title: 'Password updated',
        description: 'Sign in using your new password.',
        variant: 'success',
      });
      navigate('/login', { replace: true });
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Unable to reset password');
    }
  };

  return (
    <AuthShell
      title="Set a new password"
      description="Provide your single-use reset token and choose a new password."
      footer={
        <p className="text-center">
          <Link to="/login" className="text-primary hover:underline">
            Return to sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="reset-token">Reset Token</Label>
          <Input
            id="reset-token"
            placeholder="Paste reset token"
            error={Boolean(errors.token)}
            {...register('token')}
          />
          {errors.token && <p className="text-xs text-rose-400">{errors.token.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reset-password">New Password</Label>
          <Input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            placeholder="Min 8 chars, letters & numbers"
            error={Boolean(errors.password)}
            {...register('password')}
          />
          {errors.password && <p className="text-xs text-rose-400">{errors.password.message}</p>}
        </div>

        {serverError && (
          <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {serverError}
          </p>
        )}

        <Button type="submit" className="w-full" loading={resetMutation.isPending}>
          Update Password
        </Button>
      </form>
    </AuthShell>
  );
}
