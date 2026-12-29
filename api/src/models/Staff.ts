import mongoose, { Schema } from 'mongoose';
import { IStaff } from '../types';

const SalaryHistorySchema = new Schema({
  previousSalary: { type: Number, required: true },
  newSalary: { type: Number, required: true },
  effectiveDate: { type: Date, required: true },
  reason: { type: String, required: true, trim: true },
  incrementedBy: { type: String, trim: true },
  createdAt: { type: Date, default: Date.now }
}, { _id: false });

const StaffDocumentSchema = new Schema({
  title: { type: String, required: true, trim: true },
  type: {
    type: String,
    enum: ['id_proof', 'resume', 'certificate', 'contract', 'offer_letter', 'appointment_letter', 'qualification', 'other'],
    default: 'other'
  },
  url: { type: String, required: true, trim: true },
  fileName: { type: String, trim: true },
  note: { type: String, trim: true, default: '' },
  uploadedBy: { type: String, trim: true },
  uploadedAt: { type: Date, default: Date.now }
});

const StaffSchema = new Schema<IStaff>({
  employeeId: {
    type: String,
    required: true,
    trim: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    trim: true,
    default: ''
  },
  designation: {
    type: String,
    required: true,
    trim: true
  },
  department: {
    type: String,
    required: true,
    trim: true
  },
  dateOfJoining: {
    type: Date,
    required: true
  },
  phone: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    lowercase: true,
    trim: true,
    default: ''
  },
  address: {
    type: String,
    required: true,
    trim: true
  },
  salary: {
    type: Number,
    required: true,
    min: 0
  },
  salaryHistory: [SalaryHistorySchema],
  documents: [StaffDocumentSchema],
  status: {
    type: String,
    enum: ['active', 'inactive', 'terminated', 'resigned'],
    default: 'active'
  },
  separationDate: {
    type: Date
  },
  separationReason: {
    type: String,
    trim: true
  },
  lastWorkingDate: {
    type: Date
  },
  separationType: {
    type: String,
    enum: ['terminated', 'resigned']
  },
  branchId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Branch',
    required: true
  },
  organizationId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Organization',
    required: true
  }
}, {
  timestamps: true
});

// Indexes
// Unique within a school, not across every school
StaffSchema.index({ organizationId: 1, employeeId: 1 }, { unique: true });
StaffSchema.index({ branchId: 1 });
StaffSchema.index({ organizationId: 1 });
StaffSchema.index({ category: 1 });
StaffSchema.index({ department: 1 });
StaffSchema.index({ status: 1 });
StaffSchema.index({ name: 'text', designation: 'text' });

export const Staff = mongoose.model<IStaff>('Staff', StaffSchema);