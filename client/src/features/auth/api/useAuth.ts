import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import type { SafeUserDto } from '@/types/api';

export const CURRENT_USER_QUERY_KEY = ['current-user'] as const;

export function useCurrentUser() {
  return useQuery({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: async () => {
      try {
        const res = await apiRequest<{ user: SafeUserDto }>('/users/me');
        return res.data.user;
      } catch (error) {
        if (error instanceof ApiClientError && error.statusCode === 401) {
          return null;
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 60_000,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { email: string; password: string }) =>
      apiRequest<{ user: SafeUserDto }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, res.data.user);
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
    },
  });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; email: string; password: string }) =>
      apiRequest<{ user: SafeUserDto }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, res.data.user);
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest<null>('/auth/logout', {
        method: 'POST',
      }),
    onSuccess: () => {
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, null);
      queryClient.removeQueries({ queryKey: ['datasets'] });
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (payload: { email: string }) =>
      apiRequest<null>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (payload: { token: string; password: string }) =>
      apiRequest<null>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      name?: string;
      profile?: { title?: string; organization?: string; bio?: string; timezone?: string };
    }) =>
      apiRequest<{ user: SafeUserDto }>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, res.data.user);
    },
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { currentPassword: string; newPassword: string }) =>
      apiRequest<null>('/users/me/password', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, null);
    },
  });
}

export function useDeleteAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { currentPassword: string }) =>
      apiRequest<null>('/users/me', {
        method: 'DELETE',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, null);
      queryClient.removeQueries({ queryKey: ['datasets'] });
    },
  });
}
