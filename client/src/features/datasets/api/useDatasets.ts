import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, uploadWithProgress } from '@/lib/api-client';
import type { PaginationMeta, SafeDatasetDto } from '@/types/api';

export interface DatasetListFilters {
  search?: string;
  format?: 'all' | 'csv' | 'xlsx';
  status?: 'all' | 'pending' | 'processing' | 'ready' | 'failed';
  sort?: 'newest' | 'oldest' | 'name' | 'size';
  page?: number;
  limit?: number;
}

export function useDatasets(filters: DatasetListFilters = {}) {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.format && filters.format !== 'all') params.set('format', filters.format);
  if (filters.status && filters.status !== 'all') params.set('status', filters.status);
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));

  const queryString = params.toString();
  const path = queryString ? `/datasets?${queryString}` : '/datasets';

  return useQuery({
    queryKey: ['datasets', filters],
    queryFn: async () => {
      const res = await apiRequest<{ datasets: SafeDatasetDto[] }>(path);
      return {
        datasets: res.data.datasets,
        pagination: (res.meta?.pagination as PaginationMeta | undefined) ?? {
          page: 1,
          limit: 20,
          total: res.data.datasets.length,
          totalPages: 1,
        },
      };
    },
  });
}

export function useDataset(datasetId: string | undefined) {
  return useQuery({
    queryKey: ['dataset', datasetId],
    enabled: Boolean(datasetId),
    queryFn: async () => {
      const res = await apiRequest<{ dataset: SafeDatasetDto }>(`/datasets/${datasetId}`);
      return res.data.dataset;
    },
  });
}

export function useUploadDataset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      displayName,
      onProgress,
    }: {
      file: File;
      displayName?: string;
      onProgress?: (percent: number) => void;
    }) => {
      const formData = new FormData();
      formData.append('file', file);
      if (displayName && displayName.trim()) {
        formData.append('displayName', displayName.trim());
      }
      return uploadWithProgress<{ dataset: SafeDatasetDto }>('/datasets', formData, onProgress);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
    },
  });
}

export function useRenameDataset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, displayName }: { id: string; displayName: string }) =>
      apiRequest<{ dataset: SafeDatasetDto }>(`/datasets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ displayName }),
      }),
    onSuccess: (_res, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
      void queryClient.invalidateQueries({ queryKey: ['dataset', variables.id] });
    },
  });
}

export function useDeleteDataset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<null>(`/datasets/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: (_res, id) => {
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
      queryClient.removeQueries({ queryKey: ['dataset', id] });
    },
  });
}
