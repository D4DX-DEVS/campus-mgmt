import mongoose, { Schema, Document } from 'mongoose';

/**
 * Admission / Enquiry record — the pre-student funnel.
 * Org + branch scoped. Tracks a prospective student from first enquiry through
 * to admission (or rejection/withdrawal). On admission it can be linked to the
 * created Student via convertedStudentId.
 */
export interface IAdmission extends Document {
  applicationNo: string;
  applicantName: string;
  dateOfBirth?: Date | null;
  gender?: 'male' | 'female' | 'other';
  classApplyingFor?: string;
  academicYear?: string;
  parentName?: string;
  parentMobile?: string;
  parentEmail?: string;
  address?: string;
  previousSchool?: string;
  source: 'walk_in' | 'website' | 'referral' | 'phone' | 'social' | 'other';
  status: 'enquiry' | 'application' | 'interview' | 'offered' | 'admitted' | 'rejected' | 'withdrawn';
  enquiryDate: Date;
  followUpDate?: Date | null;
  assignedTo?: string;
  notes?: string;
  convertedStudentId?: mongoose.Types.ObjectId | null;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AdmissionSchema = new Schema<IAdmission>({
  applicationNo: { type: String, required: true, trim: true },
  applicantName: { type: String, required: true, trim: true },
  dateOfBirth: { type: Date, default: null },
  gender: { type: String, enum: ['male', 'female', 'other'] },
  classApplyingFor: { type: String, trim: true },
  academicYear: { type: String, trim: true },
  parentName: { type: String, trim: true },
  parentMobile: { type: String, trim: true },
  parentEmail: { type: String, trim: true, lowercase: true },
  address: { type: String, trim: true },
  previousSchool: { type: String, trim: true },
  source: {
    type: String,
    enum: ['walk_in', 'website', 'referral', 'phone', 'social', 'other'],
    default: 'walk_in'
  },
  status: {
    type: String,
    enum: ['enquiry', 'application', 'interview', 'offered', 'admitted', 'rejected', 'withdrawn'],
    default: 'enquiry'
  },
  enquiryDate: { type: Date, default: Date.now },
  followUpDate: { type: Date, default: null },
  assignedTo: { type: String, trim: true },
  notes: { type: String, trim: true },
  convertedStudentId: { type: Schema.Types.ObjectId as any, ref: 'Student', default: null },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true }
}, { timestamps: true });

AdmissionSchema.index({ organizationId: 1, branchId: 1, status: 1 });
AdmissionSchema.index({ branchId: 1, applicationNo: 1 }, { unique: true, sparse: true });

export const Admission = mongoose.model<IAdmission>('Admission', AdmissionSchema);
