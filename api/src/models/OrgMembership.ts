import mongoose, { Schema, Document } from 'mongoose';
import { UserRole, IPermission } from '../types';

/**
 * OrgMembership lets a single user account belong to multiple organizations.
 *
 * The User document keeps its existing single `organizationId` (the "home" org)
 * for full backward compatibility. Additional org access is expressed through
 * OrgMembership rows. Each row carries the user's role/branch/permissions
 * *within that organization*, so switching org also switches the effective
 * role and permissions.
 */
export interface IOrgMembership extends Document {
  userId: mongoose.Types.ObjectId;
  organizationId: mongoose.Types.ObjectId;
  role: UserRole;
  roleId?: mongoose.Types.ObjectId | null;
  branchId?: mongoose.Types.ObjectId;
  permissions: IPermission[];
  status: 'active' | 'inactive';
  createdAt: Date;
  updatedAt: Date;
}

const PermissionSchema = new Schema<IPermission>({
  module: { type: String, required: true },
  actions: [{ type: String, enum: ['create', 'read', 'update', 'delete'], required: true }]
}, { _id: false });

const OrgMembershipSchema = new Schema<IOrgMembership>({
  userId: {
    type: Schema.Types.ObjectId as any,
    ref: 'User',
    required: true,
    index: true
  },
  organizationId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Organization',
    required: true,
    index: true
  },
  role: {
    type: String,
    enum: ['platform_admin', 'org_admin', 'branch_admin', 'accountant', 'teacher', 'staff', 'student', 'parent'],
    required: true
  },
  roleId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Role',
    default: null
  },
  branchId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Branch'
  },
  permissions: [PermissionSchema],
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active'
  }
}, {
  timestamps: true
});

// A user can have at most one membership per organization
OrgMembershipSchema.index({ userId: 1, organizationId: 1 }, { unique: true });

export const OrgMembership = mongoose.model<IOrgMembership>('OrgMembership', OrgMembershipSchema);
