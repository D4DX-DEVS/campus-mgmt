import mongoose, { Schema, Document } from 'mongoose';
import { UserRole, IPermission } from '../types';
import { DEFAULT_ROLES } from '../config/defaultRoles';

/**
 * Role — a named, reusable permission set.
 *
 * Two kinds:
 *  - System roles (isSystem: true, organizationId: null): platform-wide
 *    defaults seeded from config/defaultRoles.ts. Visible to every org,
 *    not editable/deletable. Orgs duplicate them to customize.
 *  - Custom roles (organizationId set): created by an organization admin,
 *    fully editable by that organization.
 *
 * `baseRole` anchors the role to one of the core access levels so all
 * existing role-based guards (authorize(), org/branch isolation, portals)
 * keep working. Module-level access comes from `permissions`.
 *
 * Users reference a role via `User.roleId` / `OrgMembership.roleId`; their
 * effective permissions are resolved from this document on every request,
 * so editing a role instantly applies to every assigned user.
 */
export interface IRole extends Document {
  name: string;
  key: string;
  description?: string;
  baseRole: Exclude<UserRole, 'platform_admin'>;
  permissions: IPermission[];
  organizationId?: mongoose.Types.ObjectId | null;
  isSystem: boolean;
  status: 'active' | 'inactive';
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PermissionSchema = new Schema<IPermission>({
  module: { type: String, required: true },
  actions: [{ type: String, enum: ['create', 'read', 'update', 'delete'], required: true }]
}, { _id: false });

const RoleSchema = new Schema<IRole>({
  name: {
    type: String,
    required: [true, 'Role name is required'],
    trim: true,
    maxlength: 60
  },
  key: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  description: {
    type: String,
    trim: true,
    maxlength: 300
  },
  baseRole: {
    type: String,
    enum: ['org_admin', 'branch_admin', 'accountant', 'teacher', 'staff', 'student', 'parent'],
    required: true
  },
  permissions: [PermissionSchema],
  organizationId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Organization',
    default: null,
    index: true
  },
  isSystem: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['active', 'inactive'],
    default: 'active'
  },
  createdBy: {
    type: Schema.Types.ObjectId as any,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Unique key per scope (org roles unique within their org; system roles globally)
RoleSchema.index({ organizationId: 1, key: 1 }, { unique: true });

export const Role = mongoose.model<IRole>('Role', RoleSchema);

/** Build a URL/key-safe slug from a role name */
export const slugifyRoleKey = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50) || 'role';

/**
 * Idempotently seed the platform-wide system roles.
 * New defaults are inserted; existing system roles get their permission
 * matrix/description refreshed so platform updates roll out automatically.
 */
export async function seedSystemRoles(): Promise<void> {
  for (const def of DEFAULT_ROLES) {
    await Role.updateOne(
      { key: def.key, isSystem: true, organizationId: null },
      {
        $set: {
          name: def.name,
          description: def.description,
          baseRole: def.baseRole,
          permissions: def.permissions,
          status: 'active'
        }
        // Filter equality fields (key/isSystem/organizationId) are applied
        // automatically on insert — adding them to $setOnInsert would conflict.
      },
      { upsert: true }
    );
  }
}
