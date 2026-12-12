import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import type {
  DataProfileDto,
  DatasetVersionDto,
  ExecutionLogDto,
  RecommendationDto,
  ReportsOverviewDto,
  SafeDatasetDto,
  TransformationAuditDto,
  TransformationStepDto,
  VersionDiffDto,
  WorkflowDto,
} from '@/types/api';

export function useDatasetProfile(datasetId: string | undefined) {
  return useQuery({
    queryKey: ['dataset-profile', datasetId],
    enabled: Boolean(datasetId),
    queryFn: async () => {
      const res = await apiRequest<{ profile: DataProfileDto | null }>(`/datasets/${datasetId}/profile`);
      return res.data.profile;
    },
  });
}

export function useRunDatasetProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datasetId: string) =>
      apiRequest<{ profile: DataProfileDto; dataset: SafeDatasetDto }>(`/datasets/${datasetId}/profile`, {
        method: 'POST',
      }),
    onSuccess: (_res, datasetId) => {
      void queryClient.invalidateQueries({ queryKey: ['dataset-profile', datasetId] });
      void queryClient.invalidateQueries({ queryKey: ['dataset', datasetId] });
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
      void queryClient.invalidateQueries({ queryKey: ['reports-overview'] });
    },
  });
}

export function usePreviewCleanDataset() {
  return useMutation({
    mutationFn: ({ datasetId, steps }: { datasetId: string; steps: TransformationStepDto[] }) =>
      apiRequest<{
        fromVersion: number;
        headers: string[];
        audit: TransformationAuditDto;
        sampleRows: Array<Record<string, unknown>>;
      }>(`/datasets/${datasetId}/clean/preview`, {
        method: 'POST',
        body: JSON.stringify({ steps }),
      }),
  });
}

export function useApplyCleanDataset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ datasetId, steps, note }: { datasetId: string; steps: TransformationStepDto[]; note?: string }) =>
      apiRequest<{ version: number; audit: TransformationAuditDto; dataset: SafeDatasetDto }>(
        `/datasets/${datasetId}/clean/apply`,
        {
          method: 'POST',
          body: JSON.stringify({ steps, ...(note ? { note } : {}) }),
        },
      ),
    onSuccess: (_res, { datasetId }) => {
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
      void queryClient.invalidateQueries({ queryKey: ['dataset', datasetId] });
      void queryClient.invalidateQueries({ queryKey: ['dataset-profile', datasetId] });
      void queryClient.invalidateQueries({ queryKey: ['dataset-versions', datasetId] });
      void queryClient.invalidateQueries({ queryKey: ['executions'] });
      void queryClient.invalidateQueries({ queryKey: ['reports-overview'] });
    },
  });
}

export function useDatasetVersions(datasetId: string | undefined) {
  return useQuery({
    queryKey: ['dataset-versions', datasetId],
    enabled: Boolean(datasetId),
    queryFn: async () => {
      const res = await apiRequest<{ versions: DatasetVersionDto[] }>(`/datasets/${datasetId}/versions`);
      return res.data.versions;
    },
  });
}

export function useRollbackDataset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ datasetId, version }: { datasetId: string; version: number }) =>
      apiRequest<{ version: number; dataset: SafeDatasetDto }>(`/datasets/${datasetId}/rollback`, {
        method: 'POST',
        body: JSON.stringify({ version }),
      }),
    onSuccess: (_res, { datasetId }) => {
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
      void queryClient.invalidateQueries({ queryKey: ['dataset', datasetId] });
      void queryClient.invalidateQueries({ queryKey: ['dataset-versions', datasetId] });
      void queryClient.invalidateQueries({ queryKey: ['dataset-profile', datasetId] });
    },
  });
}

export function useCompareVersions() {
  return useMutation({
    mutationFn: ({ datasetId, a, b }: { datasetId: string; a: number; b: number }) =>
      apiRequest<{ versionA: number; versionB: number; diff: VersionDiffDto }>(
        `/datasets/${datasetId}/compare?a=${a}&b=${b}`,
      ),
  });
}

export function useRecommendations(datasetId?: string) {
  const q = datasetId ? `?datasetId=${datasetId}` : '';
  return useQuery({
    queryKey: ['recommendations', datasetId ?? 'all'],
    queryFn: async () => {
      const res = await apiRequest<{ recommendations: RecommendationDto[] }>(`/recommendations${q}`);
      return res.data.recommendations;
    },
  });
}

export function useGenerateRecommendations() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datasetId: string) =>
      apiRequest<{ recommendations: RecommendationDto[] }>('/recommendations/generate', {
        method: 'POST',
        body: JSON.stringify({ datasetId }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
      void queryClient.invalidateQueries({ queryKey: ['dataset-profile'] });
    },
  });
}

export function useApproveRecommendation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ recommendation: RecommendationDto }>(`/recommendations/${id}/approve`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
      void queryClient.invalidateQueries({ queryKey: ['dataset'] });
      void queryClient.invalidateQueries({ queryKey: ['dataset-versions'] });
      void queryClient.invalidateQueries({ queryKey: ['executions'] });
      void queryClient.invalidateQueries({ queryKey: ['reports-overview'] });
    },
  });
}

export function useDismissRecommendation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ recommendation: RecommendationDto }>(`/recommendations/${id}/dismiss`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    },
  });
}

export function useWorkflows() {
  return useQuery({
    queryKey: ['workflows'],
    queryFn: async () => {
      const res = await apiRequest<{ workflows: WorkflowDto[] }>('/workflows');
      return res.data.workflows;
    },
  });
}

export function useSaveWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      id?: string;
      name: string;
      description?: string;
      nodes: WorkflowDto['nodes'];
      edges: WorkflowDto['edges'];
    }) => {
      const { id, ...body } = payload;
      return apiRequest<{ workflow: WorkflowDto }>(id ? `/workflows/${id}` : '/workflows', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['workflows'] });
    },
  });
}

export function useDeleteWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<null>(`/workflows/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['workflows'] });
    },
  });
}

export function useRunWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ workflowId, datasetId }: { workflowId: string; datasetId: string }) =>
      apiRequest<{ version: number; execution: ExecutionLogDto }>(`/workflows/${workflowId}/run`, {
        method: 'POST',
        body: JSON.stringify({ datasetId }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['executions'] });
      void queryClient.invalidateQueries({ queryKey: ['datasets'] });
      void queryClient.invalidateQueries({ queryKey: ['dataset'] });
      void queryClient.invalidateQueries({ queryKey: ['dataset-versions'] });
      void queryClient.invalidateQueries({ queryKey: ['reports-overview'] });
    },
  });
}

export function useExecutions() {
  return useQuery({
    queryKey: ['executions'],
    queryFn: async () => {
      const res = await apiRequest<{ executions: ExecutionLogDto[] }>('/workflows/executions');
      return res.data.executions;
    },
  });
}

export function useReportsOverview() {
  return useQuery({
    queryKey: ['reports-overview'],
    queryFn: async () => {
      const res = await apiRequest<ReportsOverviewDto>('/reports/overview');
      return res.data;
    },
  });
}
