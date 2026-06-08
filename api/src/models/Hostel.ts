import mongoose, { Schema, Document } from 'mongoose';

/**
 * Hostel room. Org + branch scoped. `occupied` is kept in sync by the
 * allocation routes (best-effort) and can also be derived from active
 * allocations.
 */
export interface IHostelRoom extends Document {
  roomNumber: string;
  block?: string;
  floor?: string;
  type: 'boys' | 'girls' | 'staff';
  capacity: number;
  occupied: number;
  monthlyFee?: number;
  status: 'active' | 'inactive';
  notes?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const HostelRoomSchema = new Schema<IHostelRoom>({
  roomNumber: { type: String, required: true, trim: true },
  block: { type: String, trim: true },
  floor: { type: String, trim: true },
  type: { type: String, enum: ['boys', 'girls', 'staff'], default: 'boys' },
  capacity: { type: Number, default: 1, min: 1 },
  occupied: { type: Number, default: 0, min: 0 },
  monthlyFee: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  notes: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true }
}, { timestamps: true });

HostelRoomSchema.index({ organizationId: 1, branchId: 1 });
HostelRoomSchema.index({ branchId: 1, roomNumber: 1 }, { unique: true, sparse: true });

export const HostelRoom = mongoose.model<IHostelRoom>('HostelRoom', HostelRoomSchema);

/**
 * Hostel allocation — links a student to a room for a period.
 */
export interface IHostelAllocation extends Document {
  studentId: mongoose.Types.ObjectId;
  studentName: string;
  roomId: mongoose.Types.ObjectId;
  roomNumber: string;
  allocatedDate: Date;
  vacatedDate?: Date | null;
  status: 'active' | 'vacated';
  feeStatus: 'pending' | 'paid' | 'partial';
  notes?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const HostelAllocationSchema = new Schema<IHostelAllocation>({
  studentId: { type: Schema.Types.ObjectId as any, ref: 'Student', required: true },
  studentName: { type: String, required: true, trim: true },
  roomId: { type: Schema.Types.ObjectId as any, ref: 'HostelRoom', required: true },
  roomNumber: { type: String, trim: true },
  allocatedDate: { type: Date, default: Date.now },
  vacatedDate: { type: Date, default: null },
  status: { type: String, enum: ['active', 'vacated'], default: 'active' },
  feeStatus: { type: String, enum: ['pending', 'paid', 'partial'], default: 'pending' },
  notes: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true }
}, { timestamps: true });

HostelAllocationSchema.index({ organizationId: 1, branchId: 1, status: 1 });
HostelAllocationSchema.index({ roomId: 1, status: 1 });

export const HostelAllocation = mongoose.model<IHostelAllocation>('HostelAllocation', HostelAllocationSchema);
