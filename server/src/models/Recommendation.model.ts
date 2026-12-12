import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface IRecommendation {
  ownerId: Types.ObjectId;
  datasetId: Types.ObjectId;
  version: number;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high';
  column: string | null;
  affectedCount: number;
  step: Record<string, unknown>;
  status: 'pending' | 'applied' | 'dismissed';
  createdAt: Date;
  updatedAt: Date;
}

export type RecommendationDocument = HydratedDocument<IRecommendation>;
type RecommendationModelType = Model<IRecommendation>;

const recommendationSchema = new Schema<IRecommendation>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    datasetId: { type: Schema.Types.ObjectId, ref: 'Dataset', required: true, index: true },
    version: { type: Number, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    severity: { type: String, enum: ['low', 'medium', 'high'], required: true },
    column: { type: String, default: null },
    affectedCount: { type: Number, default: 0 },
    step: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['pending', 'applied', 'dismissed'], default: 'pending' },
  },
  { timestamps: true },
);

export const RecommendationModel =
  (mongoose.models.Recommendation as RecommendationModelType | undefined) ??
  mongoose.model<IRecommendation, RecommendationModelType>('Recommendation', recommendationSchema);
