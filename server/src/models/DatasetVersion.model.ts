import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface IDatasetVersion {
  datasetId: Types.ObjectId;
  ownerId: Types.ObjectId;
  version: number;
  parentVersion: number | null;
  storageKey: string;
  fileSize: number;
  rowCount: number;
  columnCount: number;
  headers: string[];
  source: 'upload' | 'cleaning' | 'workflow' | 'rollback';
  stepsApplied: Array<Record<string, unknown>>;
  qualityScore: number | null;
  note: string | null;
  createdAt: Date;
}

export type DatasetVersionDocument = HydratedDocument<IDatasetVersion>;
type DatasetVersionModelType = Model<IDatasetVersion>;

const datasetVersionSchema = new Schema<IDatasetVersion>(
  {
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    version: { type: Number, required: true, min: 1 },
    parentVersion: { type: Number, default: null },
    storageKey: { type: String, required: true, select: false },
    fileSize: { type: Number, required: true, min: 0 },
    rowCount: { type: Number, required: true, min: 0 },
    columnCount: { type: Number, required: true, min: 0 },
    headers: { type: [String], default: [] },
    source: { type: String, enum: ['upload', 'cleaning', 'workflow', 'rollback'], required: true },
    stepsApplied: { type: Schema.Types.Mixed, default: [] },
    qualityScore: { type: Number, default: null },
    note: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

datasetVersionSchema.index({ datasetId: 1, version: 1 }, { unique: true });

export const DatasetVersionModel =
  (mongoose.models.DatasetVersion as DatasetVersionModelType | undefined) ??
  mongoose.model<IDatasetVersion, DatasetVersionModelType>('DatasetVersion', datasetVersionSchema);
