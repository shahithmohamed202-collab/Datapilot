import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface WorkflowNode {
  id: string;
  type: string;
  position?: { x: number; y: number };
  config?: Record<string, unknown>;
}

export interface WorkflowEdge {
  id?: string;
  source: string;
  target: string;
}

export interface IWorkflow {
  ownerId: Types.ObjectId;
  name: string;
  description: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: Date;
  updatedAt: Date;
}

export type WorkflowDocument = HydratedDocument<IWorkflow>;
type WorkflowModelType = Model<IWorkflow>;

const workflowSchema = new Schema<IWorkflow>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, default: '', maxlength: 500 },
    nodes: { type: Schema.Types.Mixed, default: [] },
    edges: { type: Schema.Types.Mixed, default: [] },
  },
  { timestamps: true },
);

workflowSchema.index({ ownerId: 1, updatedAt: -1 });

export const WorkflowModel =
  (mongoose.models.Workflow as WorkflowModelType | undefined) ??
  mongoose.model<IWorkflow, WorkflowModelType>('Workflow', workflowSchema);
