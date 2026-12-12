import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';
import type {
  DatasetColumnMetadata,
  DatasetFormat,
  DatasetProcessingStatus,
  SafeDatasetDto,
} from '../types/dataset.types';

export interface IDataset {
  ownerId: Types.ObjectId;
  originalFilename: string;
  displayName: string;
  fileFormat: DatasetFormat;
  fileSize: number;
  rowCount: number;
  columnCount: number;
  columns: DatasetColumnMetadata[];
  previewRows: Array<Record<string, unknown>>;
  storageKey: string;
  processingStatus: DatasetProcessingStatus;
  processingError: string | null;
  qualityScore: number | null;
  latestVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IDatasetMethods {
  toSafeDto(): SafeDatasetDto;
}

export type DatasetDocument = HydratedDocument<IDataset, IDatasetMethods>;
type DatasetModelType = Model<IDataset, object, IDatasetMethods>;

const columnMetadataSchema = new Schema<DatasetColumnMetadata>(
  {
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, trim: true },
    inferredType: {
      type: String,
      enum: ['integer', 'number', 'boolean', 'date', 'email', 'string', 'empty'],
      required: true,
    },
    nullCount: { type: Number, required: true, min: 0 },
    sampleValues: { type: [String], default: [] },
  },
  { _id: false },
);

const datasetSchema = new Schema<IDataset, DatasetModelType, IDatasetMethods>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    originalFilename: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 180,
    },
    fileFormat: {
      type: String,
      enum: ['csv', 'xlsx'],
      required: true,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },
    rowCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    columnCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    columns: {
      type: [columnMetadataSchema],
      default: [],
    },
    previewRows: {
      type: Schema.Types.Mixed,
      default: () => [],
    },
    storageKey: {
      type: String,
      required: true,
      select: false,
    },
    processingStatus: {
      type: String,
      enum: ['pending', 'processing', 'ready', 'failed'],
      default: 'pending',
    },
    processingError: {
      type: String,
      default: null,
    },
    qualityScore: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },
    latestVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.storageKey;
        delete ret.__v;
        return ret;
      },
    },
  },
);

datasetSchema.index({ ownerId: 1, createdAt: -1 });
datasetSchema.index({ ownerId: 1, fileFormat: 1, processingStatus: 1 });

datasetSchema.methods.toSafeDto = function toSafeDto(): SafeDatasetDto {
  return {
    id: String(this._id),
    ownerId: String(this.ownerId),
    originalFilename: this.originalFilename,
    displayName: this.displayName,
    fileFormat: this.fileFormat,
    fileSize: this.fileSize,
    rowCount: this.rowCount,
    columnCount: this.columnCount,
    columns: this.columns,
    previewRows: this.previewRows,
    processingStatus: this.processingStatus,
    processingError: this.processingError ?? null,
    qualityScore: this.qualityScore ?? null,
    latestVersion: this.latestVersion ?? 1,
    createdAt: this.createdAt.toISOString(),
    updatedAt: this.updatedAt.toISOString(),
  };
};

export const DatasetModel =
  (mongoose.models.Dataset as DatasetModelType | undefined) ??
  mongoose.model<IDataset, DatasetModelType>('Dataset', datasetSchema);
