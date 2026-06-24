import mongoose, { Schema, Document } from 'mongoose';

/**
 * Student discipline / conduct record. Org + branch scoped. Covers both
 * negative incidents (warning/suspension/detention) and positive recognition
 * (merit/award) via signed `points`.
 */
export interface IDisciplineRecord extends Document {
  studentId: mongoose.Types.ObjectId;
  studentName: string;
  className?: string;
  date: Date;
  type: 'incident' | 'warning' | 'suspension' | 'detention' | 'merit' | 'award';
  severity: 'low' | 'medium' | 'high';
  title: string;
  description?: string;
  actionTaken?: string;
  points: number;
  reportedBy?: string;
  status: 'open' | 'resolved';
  resolvedDate?: Date | null;
  notes?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const DisciplineRecordSchema = new Schema<IDisciplineRecord>({
  studentId: { type: Schema.Types.ObjectId as any, ref: 'Student', required: true },
  studentName: { type: String, required: true, trim: true },
  className: { type: String, trim: true },
  date: { type: Date, default: Date.now },
  type: {
    type: String,
    enum: ['incident', 'warning', 'suspension', 'detention', 'merit', 'award'],
    default: 'incident'
  },
  severity: { type: String, enum: ['low', 'medium', 'high'], default: 'low' },
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  actionTaken: { type: String, trim: true },
  points: { type: Number, default: 0 },
  reportedBy: { type: String, trim: true },
  status: { type: String, enum: ['open', 'resolved'], default: 'open' },
  resolvedDate: { type: Date, default: null },
  notes: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true }
}, { timestamps: true });

DisciplineRecordSchema.index({ organizationId: 1, branchId: 1, date: -1 });
DisciplineRecordSchema.index({ studentId: 1, date: -1 });

export const DisciplineRecord = mongoose.model<IDisciplineRecord>('DisciplineRecord', DisciplineRecordSchema);
