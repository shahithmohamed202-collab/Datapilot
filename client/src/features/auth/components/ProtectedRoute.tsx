import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ErrorState } from '@/components/feedback/ErrorState';
import { SkeletonCard } from '@/components/ui/skeleton';
import { useCurrentUser } from '../api/useAuth';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { data: user, isLoading, isError, error, refetch, isFetching } = useCurrentUser();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl py-8">
        <SkeletonCard />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <ErrorState
          title="Unable to verify session"
          message="Could not reach the DataPilot authentication service."
          technicalDetails={error instanceof Error ? error.message : 'Network error'}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
