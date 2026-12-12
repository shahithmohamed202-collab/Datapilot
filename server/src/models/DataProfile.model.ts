import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface ColumnProfileStats {
  name: string;
  inferredType: string;
  nullCount: number;
  nullPct: number;
  uniqueCount: number;
  whitespaceCount: number;
  numericStats: { min: number; max: number; mean: number; median: number } | null;
  topValues: Array<{ value: string; count: number }>;
}

export interface QualityIssue {
  id: string;
  type:
    | 'missing_values'
    | 'duplicate_rows'
    | 'whitespace'
    | 'inconsistent_categories'
    | 'outliers'
    | 'empty_column';
  severity: 'low' | 'medium' | 'high';
  column: string | null;
  description: string;
  affectedCount: number;
  sampleRows: number[];
}

export interface QualityScoreBreakdown {
  overall: number;
  completeness: number;
  uniqueness: number;
  validity: number;
  consistency: number;
}

export interface IDataProfile {
  datasetId: Types.ObjectId;
  ownerId: Types.ObjectId;
  version: number;
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  score: QualityScoreBreakdown;
  columns: ColumnProfileStats[];
  issues: QualityIssue[];
  durationMs: number;
  createdAt: Date;
}

export type DataProfileDocument = HydratedDocument<IDataProfile>;
type DataProfileModelType = Model<IDataProfile>;

const dataProfileSchema = new Schema<IDataProfile>(
  {
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    version: { type: Number, required: true, min: 1 },
    rowCount: { type: Number, required: true, min: 0 },
    columnCount: { type: Number, required: true, min: 0 },
    duplicateRowCount: { type: Number, required: true, min: 0 },
    score: { type: Schema.Types.Mixed, required: true },
    columns: { type: Schema.Types.Mixed, default: [] },
    issues: { type: Schema.Types.Mixed, default: [] },
    durationMs: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

dataProfileSchema.index({ datasetId: 1, version: -1, createdAt: -1 });

export const DataProfileModel =
  (mongoose.models.DataProfile as DataProfileModelType | undefined) ??
  mongoose.model<IDataProfile, DataProfileModelType>('DataProfile', dataProfileSchema);
