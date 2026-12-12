export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
  correlationId?: string;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  correlationId?: string;
  timestamp: string;
}

export interface HealthReportData {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  database: {
    state: 'disconnected' | 'connected' | 'connecting' | 'disconnecting';
    connected: boolean;
  };
  capabilities: {
    csvParser: boolean;
    excelParser: boolean;
    transformations: boolean;
    authRoutesImplemented: boolean;
    datasetPipelineImplemented: boolean;
  };
}

export interface SafeUserDto {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  accountStatus: 'active' | 'suspended' | 'deleted';
  emailVerified: boolean;
  profile: {
    title?: string;
    organization?: string;
    bio?: string;
    timezone?: string;
  };
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DatasetColumnMetadata {
  name: string;
  normalizedName: string;
  inferredType: 'integer' | 'number' | 'boolean' | 'date' | 'email' | 'string' | 'empty';
  nullCount: number;
  sampleValues: string[];
}

export interface SafeDatasetDto {
  id: string;
  ownerId: string;
  originalFilename: string;
  displayName: string;
  fileFormat: 'csv' | 'xlsx';
  fileSize: number;
  rowCount: number;
  columnCount: number;
  columns: DatasetColumnMetadata[];
  previewRows: Array<Record<string, unknown>>;
  processingStatus: 'pending' | 'processing' | 'ready' | 'failed';
  processingError: string | null;
  qualityScore: number | null;
  latestVersion?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ColumnProfileDto {
  name: string;
  inferredType: string;
  nullCount: number;
  nullPct: number;
  uniqueCount: number;
  whitespaceCount: number;
  numericStats: { min: number; max: number; mean: number; median: number } | null;
  topValues: Array<{ value: string; count: number }>;
}

export interface QualityIssueDto {
  id: string;
  type: string;
  severity: 'low' | 'medium' | 'high';
  column: string | null;
  description: string;
  affectedCount: number;
  sampleRows: number[];
}

export interface DataProfileDto {
  _id: string;
  datasetId: string;
  version: number;
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  score: {
    overall: number;
    completeness: number;
    uniqueness: number;
    validity: number;
    consistency: number;
  };
  columns: ColumnProfileDto[];
  issues: QualityIssueDto[];
  durationMs: number;
  createdAt: string;
}

export interface TransformationStepDto {
  type:
    | 'trim_whitespace'
    | 'normalize_nulls'
    | 'deduplicate_rows'
    | 'snake_case_headers'
    | 'fill_missing'
    | 'standardize_categories'
    | 'handle_outliers'
    | 'drop_empty_columns';
  column?: string;
  strategy?: 'mean' | 'median' | 'mode' | 'constant';
  value?: string | number | boolean;
  action?: 'clip' | 'remove';
}

export interface TransformationAuditDto {
  stepsApplied: string[];
  rowsBefore: number;
  rowsAfter: number;
  duplicatesRemoved: number;
  cellsModified: number;
}

export interface DatasetVersionDto {
  _id: string;
  version: number;
  parentVersion: number | null;
  fileSize: number;
  rowCount: number;
  columnCount: number;
  headers: string[];
  source: 'upload' | 'cleaning' | 'workflow' | 'rollback';
  qualityScore: number | null;
  note: string | null;
  createdAt: string;
}

export interface VersionDiffDto {
  columnsAdded: string[];
  columnsRemoved: string[];
  rowsBefore: number;
  rowsAfter: number;
  rowsAdded: number;
  rowsRemoved: number;
  cellsModified: number;
}

export interface ExecutionLogDto {
  _id: string;
  datasetId: string;
  datasetName: string;
  workflowName?: string | null;
  kind: 'cleaning' | 'workflow';
  status: 'succeeded' | 'failed';
  fromVersion: number;
  toVersion: number | null;
  steps: Array<Record<string, unknown>>;
  audit: TransformationAuditDto | null;
  qualityBefore: number | null;
  qualityAfter: number | null;
  durationMs: number;
  error: string | null;
  createdAt: string;
}

export interface RecommendationDto {
  _id: string;
  datasetId: string;
  version: number;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high';
  column: string | null;
  affectedCount: number;
  step: TransformationStepDto;
  status: 'pending' | 'applied' | 'dismissed';
  createdAt: string;
}

export interface WorkflowDto {
  _id: string;
  name: string;
  description: string;
  nodes: Array<{ id: string; type: string; position?: { x: number; y: number }; config?: Record<string, unknown> }>;
  edges: Array<{ id?: string; source: string; target: string }>;
  updatedAt: string;
}

export interface ReportsOverviewDto {
  summary: {
    totalDatasets: number;
    totalRows: number;
    avgQuality: number | null;
    totalExecutions: number;
    totalWorkflows: number;
    totalProfiles: number;
    duplicatesRemoved: number;
    cellsModified: number;
  };
  datasets: Array<{
    id: string;
    displayName: string;
    fileFormat: 'csv' | 'xlsx';
    rowCount: number;
    columnCount: number;
    qualityScore: number | null;
    latestVersion: number;
    updatedAt: string;
  }>;
  recentExecutions: ExecutionLogDto[];
}
