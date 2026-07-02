import mongoose, { Schema, Document } from 'mongoose';

/**
 * Per-student health profile (one per student). Org + branch scoped.
 */
export interface IHealthRecord extends Document {
  studentId: mongoose.Types.ObjectId;
  studentName: string;
  className?: string;
  bloodGroup?: string;
  height?: number;
  weight?: number;
  allergies?: string;
  medicalConditions?: string;
  medications?: string;
  emergencyContact?: string;
  emergencyPhone?: string;
  doctorName?: string;
  doctorPhone?: string;
  lastCheckupDate?: Date | null;
  notes?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const HealthRecordSchema = new Schema<IHealthRecord>({
  studentId: { type: Schema.Types.ObjectId as any, ref: 'Student', required: true },
  studentName: { type: String, required: true, trim: true },
  className: { type: String, trim: true },
  bloodGroup: { type: String, trim: true },
  height: { type: Number, min: 0 },
  weight: { type: Number, min: 0 },
  allergies: { type: String, trim: true },
  medicalConditions: { type: String, trim: true },
  medications: { type: String, trim: true },
  emergencyContact: { type: String, trim: true },
  emergencyPhone: { type: String, trim: true },
  doctorName: { type: String, trim: true },
  doctorPhone: { type: String, trim: true },
  lastCheckupDate: { type: Date, default: null },
  notes: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true }
}, { timestamps: true });

HealthRecordSchema.index({ organizationId: 1, branchId: 1 });
HealthRecordSchema.index({ studentId: 1 }, { unique: true });

export const HealthRecord = mongoose.model<IHealthRecord>('HealthRecord', HealthRecordSchema);

/**
 * A discrete clinic/health log entry (illness, injury, checkup, vaccination).
 */
export interface IHealthIncident extends Document {
  studentId: mongoose.Types.ObjectId;
  studentName: string;
  date: Date;
  type: 'illness' | 'injury' | 'checkup' | 'vaccination' | 'other';
  description: string;
  treatment?: string;
  actionTaken?: string;
  recordedBy?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const HealthIncidentSchema = new Schema<IHealthIncident>({
  studentId: { type: Schema.Types.ObjectId as any, ref: 'Student', required: true },
  studentName: { type: String, required: true, trim: true },
  date: { type: Date, default: Date.now },
  type: { type: String, enum: ['illness', 'injury', 'checkup', 'vaccination', 'other'], default: 'illness' },
  description: { type: String, required: true, trim: true },
  treatment: { type: String, trim: true },
  actionTaken: { type: String, trim: true },
  recordedBy: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true }
}, { timestamps: true });

HealthIncidentSchema.index({ organizationId: 1, branchId: 1, date: -1 });
HealthIncidentSchema.index({ studentId: 1, date: -1 });

export const HealthIncident = mongoose.model<IHealthIncident>('HealthIncident', HealthIncidentSchema);
