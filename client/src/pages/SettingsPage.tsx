import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Monitor, Moon, RotateCcw, Sun, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/design-system/toast';
import {
  SIDEBAR_STORAGE_KEY,
  THEME_STORAGE_KEY,
  useTheme,
  type ThemeMode,
} from '@/design-system/theme';
import {
  useChangePassword,
  useCurrentUser,
  useDeleteAccount,
  useUpdateProfile,
} from '@/features/auth/api/useAuth';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  title: z.string().trim().max(100).optional(),
  organization: z.string().trim().max(120).optional(),
  timezone: z.string().trim().max(64).optional(),
  bio: z.string().trim().max(500).optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'At least 8 characters')
    .regex(/[A-Za-z]/, 'Include at least one letter')
    .regex(/\d/, 'Include at least one number'),
});

type ProfileFormValues = z.infer<typeof profileSchema>;
type PasswordFormValues = z.infer<typeof passwordSchema>;

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: typeof Moon; detail: string }> = [
  { value: 'dark', label: 'Dark (Default)', icon: Moon, detail: 'Deep navy & charcoal workspace' },
  { value: 'light', label: 'Light', icon: Sun, detail: 'High-contrast daylight surface' },
  { value: 'system', label: 'System', icon: Monitor, detail: 'Follow OS appearance setting' },
];

export function SettingsPage() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { notify } = useToast();
  const { data: user } = useCurrentUser();
  const updateProfileMutation = useUpdateProfile();
  const changePasswordMutation = useChangePassword();
  const deleteAccountMutation = useDeleteAccount();

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name ?? '',
      title: user?.profile?.title ?? '',
      organization: user?.profile?.organization ?? '',
      timezone: user?.profile?.timezone ?? '',
      bio: user?.profile?.bio ?? '',
    },
  });

  useEffect(() => {
    if (user) {
      profileForm.reset({
        name: user.name,
        title: user.profile?.title ?? '',
        organization: user.profile?.organization ?? '',
        timezone: user.profile?.timezone ?? '',
        bio: user.profile?.bio ?? '',
      });
    }
  }, [user, profileForm]);

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

  const handleProfileSave = async (values: ProfileFormValues) => {
    try {
      await updateProfileMutation.mutateAsync({
        name: values.name,
        profile: {
          title: values.title,
          organization: values.organization,
          timezone: values.timezone,
          bio: values.bio,
        },
      });
      notify({ title: 'Profile saved', variant: 'success' });
    } catch (error) {
      notify({
        title: 'Unable to update profile',
        description: error instanceof Error ? error.message : undefined,
        variant: 'error',
      });
    }
  };

  const handlePasswordChange = async (values: PasswordFormValues) => {
    try {
      await changePasswordMutation.mutateAsync(values);
      notify({
        title: 'Password updated',
        description: 'Please sign in with your new password.',
        variant: 'success',
      });
      navigate('/login', { replace: true });
    } catch (error) {
      notify({
        title: 'Password change failed',
        description: error instanceof Error ? error.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) return;
    try {
      await deleteAccountMutation.mutateAsync({ currentPassword: deletePassword });
      notify({ title: 'Account deleted', variant: 'info' });
      setDeleteDialogOpen(false);
      navigate('/login', { replace: true });
    } catch (error) {
      notify({
        title: 'Unable to delete account',
        description: error instanceof Error ? error.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleResetPreferences = () => {
    try {
      localStorage.removeItem(THEME_STORAGE_KEY);
      localStorage.removeItem(SIDEBAR_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setTheme('dark');
    notify({
      title: 'Workspace preferences reset',
      description: 'Theme restored to Dark default and saved layout flags cleared.',
      variant: 'info',
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your profile, account security, appearance preferences, and destructive actions."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setConfirmResetOpen(true)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Preferences
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Profile Details</CardTitle>
              {user && (
                <div className="flex items-center gap-1.5">
                  <Badge variant="violet">{user.role}</Badge>
                  <Badge variant={user.emailVerified ? 'success' : 'warning'}>
                    {user.emailVerified ? 'Email verified' : 'Unverified'}
                  </Badge>
                </div>
              )}
            </div>
            <CardDescription>
              Update your name and workspace profile metadata stored in MongoDB.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void profileForm.handleSubmit(handleProfileSave)(e)}
              className="space-y-3.5"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Full Name</Label>
                <Input
                  id="profile-name"
                  error={Boolean(profileForm.formState.errors.name)}
                  {...profileForm.register('name')}
                />
                {profileForm.formState.errors.name && (
                  <p className="text-xs text-rose-400">
                    {profileForm.formState.errors.name.message}
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="profile-title">Title</Label>
                  <Input
                    id="profile-title"
                    placeholder="Data Engineer"
                    {...profileForm.register('title')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="profile-org">Organization</Label>
                  <Input
                    id="profile-org"
                    placeholder="Acme Analytics"
                    {...profileForm.register('organization')}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-tz">Timezone</Label>
                <Input
                  id="profile-tz"
                  placeholder="UTC / America/New_York"
                  {...profileForm.register('timezone')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-bio">Bio</Label>
                <Input id="profile-bio" placeholder="Short bio" {...profileForm.register('bio')} />
              </div>

              <Button type="submit" size="sm" loading={updateProfileMutation.isPending}>
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>
                Updating your password revokes all active refresh sessions.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => void passwordForm.handleSubmit(handlePasswordChange)(e)}
                className="space-y-3.5"
                noValidate
              >
                <div className="space-y-1.5">
                  <Label htmlFor="current-pw">Current Password</Label>
                  <Input
                    id="current-pw"
                    type="password"
                    error={Boolean(passwordForm.formState.errors.currentPassword)}
                    {...passwordForm.register('currentPassword')}
                  />
                  {passwordForm.formState.errors.currentPassword && (
                    <p className="text-xs text-rose-400">
                      {passwordForm.formState.errors.currentPassword.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="new-pw">New Password</Label>
                  <Input
                    id="new-pw"
                    type="password"
                    error={Boolean(passwordForm.formState.errors.newPassword)}
                    {...passwordForm.register('newPassword')}
                  />
                  {passwordForm.formState.errors.newPassword && (
                    <p className="text-xs text-rose-400">
                      {passwordForm.formState.errors.newPassword.message}
                    </p>
                  )}
                </div>

                <Button type="submit" size="sm" loading={changePasswordMutation.isPending}>
                  Update Password
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Appearance &amp; Theme</CardTitle>
              <CardDescription>
                Dark mode is active by default across DataPilot.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {THEME_OPTIONS.map(({ value, label, icon: Icon, detail }) => {
                const selected = theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setTheme(value);
                      notify({ title: `Theme set to ${label}`, variant: 'success' });
                    }}
                    className={`flex w-full items-center justify-between rounded-md border px-3.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      selected
                        ? 'border-primary/60 bg-primary/10 text-foreground'
                        : 'border-border bg-surface-subtle text-muted-foreground hover:bg-accent hover:text-foreground'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-medium text-foreground">{label}</p>
                        <p className="text-[11px] text-muted-foreground">{detail}</p>
                      </div>
                    </div>
                    {selected && (
                      <span className="text-[11px] font-medium text-primary">Active</span>
                    )}
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card className="border-rose-500/30">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-rose-300">Danger Zone</CardTitle>
            <CardDescription>
              Permanently delete your account, session tokens, and all uploaded datasets.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => {
              setDeletePassword('');
              setDeleteDialogOpen(true);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Account
          </Button>
        </CardHeader>
      </Card>

      <ConfirmDialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Reset workspace preferences?"
        description="This clears locally stored theme and sidebar layout preferences and restores the default dark interface."
        confirmLabel="Reset Preferences"
        destructive
        onConfirm={handleResetPreferences}
      />

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete your DataPilot account?</DialogTitle>
            <DialogDescription>
              This action is irreversible. Enter your current password to permanently delete your
              account and all owned datasets.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="delete-account-password">Current Password</Label>
            <Input
              id="delete-account-password"
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter password to confirm"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              loading={deleteAccountMutation.isPending}
              disabled={!deletePassword}
              onClick={() => void handleDeleteAccount()}
            >
              Permanently Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
