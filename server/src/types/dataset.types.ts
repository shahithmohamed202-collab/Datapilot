export type DatasetFormat = 'csv' | 'xlsx';
export type DatasetProcessingStatus = 'pending' | 'processing' | 'ready' | 'failed';
export type InferredColumnType =
  | 'integer'
  | 'number'
  | 'boolean'
  | 'date'
  | 'email'
  | 'string'
  | 'empty';

export interface DatasetColumnMetadata {
  name: string;
  normalizedName: string;
  inferredType: InferredColumnType;
  nullCount: number;
  sampleValues: string[];
}

export interface SafeDatasetDto {
  id: string;
  ownerId: string;
  originalFilename: string;
  displayName: string;
  fileFormat: DatasetFormat;
  fileSize: number;
  rowCount: number;
  columnCount: number;
  columns: DatasetColumnMetadata[];
  previewRows: Array<Record<string, unknown>>;
  processingStatus: DatasetProcessingStatus;
  processingError: string | null;
  qualityScore: number | null;
  latestVersion: number;
  createdAt: string;
  updatedAt: string;
}
