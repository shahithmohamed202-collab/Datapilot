import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useForgotPassword } from '@/features/auth/api/useAuth';
import { AuthShell } from './AuthShell';

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const forgotMutation = useForgotPassword();
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotValues) => {
    setServerError(null);
    try {
      const res = await forgotMutation.mutateAsync(values);
      setSubmittedMessage(res.message);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Unable to send reset request');
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      description="Enter your account email to receive single-use password reset instructions."
      footer={
        <div className="flex items-center justify-between">
          <Link to="/login" className="text-primary hover:underline">
            Back to sign in
          </Link>
          <Link to="/reset-password" className="text-muted-foreground hover:text-foreground">
            Have a reset token?
          </Link>
        </div>
      }
    >
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="forgot-email">Email</Label>
          <Input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder="analyst@company.com"
            error={Boolean(errors.email)}
            {...register('email')}
          />
          {errors.email && <p className="text-xs text-rose-400">{errors.email.message}</p>}
        </div>

        {submittedMessage && (
          <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {submittedMessage}
          </p>
        )}

        {serverError && (
          <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {serverError}
          </p>
        )}

        <Button type="submit" className="w-full" loading={forgotMutation.isPending}>
          Send Reset Instructions
        </Button>
      </form>
    </AuthShell>
  );
}
