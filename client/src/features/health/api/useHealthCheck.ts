import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import type { HealthReportData } from '@/types/api';

export function useHealthCheck() {
  return useQuery({
    queryKey: ['system-health'],
    queryFn: () => apiRequest<HealthReportData>('/health'),
    retry: 1,
    refetchOnWindowFocus: false,
  });
}
