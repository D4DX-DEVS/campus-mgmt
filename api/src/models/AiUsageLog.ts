import mongoose, { Schema } from 'mongoose';

export interface IAiUsageLog {
  _id: string;
  feature: string;            // e.g. 'questions', 'remarks', 'compose', 'analytics'
  model: string;              // gemini model used
  userId: mongoose.Types.ObjectId;
  userName: string;
  promptTokens: number;
  responseTokens: number;
  latencyMs: number;
  success: boolean;
  error?: string;
  organizationId?: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const AiUsageLogSchema = new Schema<IAiUsageLog>({
  feature: { type: String, required: true, index: true },
  model: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId as any, ref: 'User', required: true },
  userName: { type: String, default: '' },
  promptTokens: { type: Number, default: 0 },
  responseTokens: { type: Number, default: 0 },
  latencyMs: { type: Number, default: 0 },
  success: { type: Boolean, default: true },
  error: { type: String },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', index: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch' },
}, { timestamps: { createdAt: true, updatedAt: false } });

AiUsageLogSchema.index({ organizationId: 1, createdAt: -1 });

export const AiUsageLog = mongoose.model<IAiUsageLog>('AiUsageLog', AiUsageLogSchema);
