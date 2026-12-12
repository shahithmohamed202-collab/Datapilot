import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface IExecutionLog {
  ownerId: Types.ObjectId;
  datasetId: Types.ObjectId;
  datasetName: string;
  workflowId?: Types.ObjectId | null;
  workflowName?: string | null;
  kind: 'cleaning' | 'workflow';
  status: 'succeeded' | 'failed';
  fromVersion: number;
  toVersion: number | null;
  steps: Array<Record<string, unknown>>;
  audit: {
    rowsBefore: number;
    rowsAfter: number;
    duplicatesRemoved: number;
    cellsModified: number;
  } | null;
  qualityBefore: number | null;
  qualityAfter: number | null;
  durationMs: number;
  error: string | null;
  createdAt: Date;
}

export type ExecutionLogDocument = HydratedDocument<IExecutionLog>;
type ExecutionLogModelType = Model<IExecutionLog>;

const executionLogSchema = new Schema<IExecutionLog>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    datasetName: { type: String, required: true },
    workflowId: { type: Schema.Types.ObjectId, ref: 'Workflow', default: null },
    workflowName: { type: String, default: null },
    kind: { type: String, enum: ['cleaning', 'workflow'], required: true },
    status: { type: String, enum: ['succeeded', 'failed'], required: true },
    fromVersion: { type: Number, required: true },
    toVersion: { type: Number, default: null },
    steps: { type: Schema.Types.Mixed, default: [] },
    audit: { type: Schema.Types.Mixed, default: null },
    qualityBefore: { type: Number, default: null },
    qualityAfter: { type: Number, default: null },
    durationMs: { type: Number, default: 0 },
    error: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

executionLogSchema.index({ ownerId: 1, createdAt: -1 });

export const ExecutionLogModel =
  (mongoose.models.ExecutionLog as ExecutionLogModelType | undefined) ??
  mongoose.model<IExecutionLog, ExecutionLogModelType>('ExecutionLog', executionLogSchema);
