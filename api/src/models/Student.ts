import mongoose, { Schema } from 'mongoose';
import { IStudent } from '../types';

const StudentSchema = new Schema<IStudent>({
  admissionNo: {
    type: String,
    required: true,
    trim: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  classId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Class',
    required: true
  },
  class: {
    type: String,
    required: true,
    trim: true
  },
  section: {
    type: String,
    required: false,
    default: '',
    trim: true
  },
  dateOfBirth: {
    type: Date,
    required: true
  },
  dateOfAdmission: {
    type: Date,
    required: true
  },
  fatherName: {
    type: String,
    required: false,
    trim: true
  },
  fatherPhone: {
    type: String,
    required: false,
    trim: true
  },
  fatherEmail: {
    type: String,
    lowercase: true,
    trim: true
  },
  fatherJobCompany: {
    type: String,
    trim: true
  },
  motherName: {
    type: String,
    required: false,
    trim: true
  },
  motherPhone: {
    type: String,
    required: false,
    trim: true
  },
  motherEmail: {
    type: String,
    lowercase: true,
    trim: true
  },
  motherJobCompany: {
    type: String,
    trim: true
  },
  // legacy guardian fields
  guardianName: {
    type: String,
    required: false,
    trim: true
  },
  guardianPhone: {
    type: String,
    required: false,
    trim: true
  },
  guardianEmail: {
    type: String,
    lowercase: true,
    trim: true
  },
  gender: {
    type: String,
    enum: ['male', 'female'],
    required: true
  },
  address: {
    type: String,
    required: true,
    trim: true
  },
  transport: {
    type: String,
    enum: ['school', 'own', 'none'],
    default: 'none'
  },
  transportRoute: {
    type: String,
    trim: true
  },
  // Decides which transport fee the student pays when fees differ by distance
  transportDistanceGroup: {
    type: String,
    enum: ['', 'group1', 'group2', 'group3', 'group4']
  },
  // History of transport changes — each entry records the previous type with its effective date range
  transportHistory: [{
    transport: {
      type: String,
      enum: ['school', 'own', 'none'],
      required: true
    },
    transportRoute: {
      type: String,
      trim: true
    },
    transportDistanceGroup: String,
    effectiveFrom: {
      type: Date,
      required: true
    },
    effectiveTo: {
      type: Date,
      required: true
    },
    changedBy: {
      type: String,
      trim: true
    }
  }],
  status: {
    type: String,
    enum: ['active', 'inactive', 'suspended', 'tc_issued'],
    default: 'active'
  },
  // TC (Transfer Certificate) fields
  tcIssued: {
    type: Boolean,
    default: false
  },
  tcNumber: {
    type: String,
    trim: true
  },
  tcDate: {
    type: Date
  },
  tcReason: {
    type: String,
    trim: true
  },
  // Suspension fields
  suspensionDate: {
    type: Date
  },
  suspensionReason: {
    type: String,
    trim: true
  },
  suspensionEndDate: {
    type: Date
  },
  isStaffChild: {
    type: Boolean,
    default: false
  },
  // Promotion tracking
  lastPromotedAt: {
    type: Date
  },
  lastPromotedYear: {
    type: String,
    trim: true
  },
  promotionHistory: [{
    fromClass: { type: String, trim: true },
    fromClassId: { type: Schema.Types.ObjectId as any, ref: 'Class' },
    fromBranchId: { type: Schema.Types.ObjectId as any, ref: 'Branch' },
    toClass: { type: String, trim: true },
    fromSection: { type: String, trim: true },
    toSection: { type: String, trim: true },
    fromAcademicYear: { type: String, trim: true },
    toAcademicYear: { type: String, trim: true },
    status: { type: String, enum: ['promoted', 'detained', 'tc_issued'] },
    promotedAt: { type: Date, default: Date.now },
    promotedBy: { type: String, trim: true }
  }],
  branchId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Branch',
    required: true
  },
  organizationId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Organization',
    required: true
  },
  // Internal branch-transfer traceability
  transferredFromBranchId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Branch'
  },
  transferredToBranchId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Branch'
  },
  transferredFromAdmissionNo: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

// Indexes (admissionNo already has unique index)
// Unique within a school, not across every school
StudentSchema.index({ organizationId: 1, admissionNo: 1 }, { unique: true });
StudentSchema.index({ branchId: 1 });
StudentSchema.index({ organizationId: 1 });
StudentSchema.index({ class: 1, section: 1 });
StudentSchema.index({ status: 1 });
StudentSchema.index({ name: 'text', fatherName: 'text', motherName: 'text' });

export const Student = mongoose.model<IStudent>('Student', StudentSchema);