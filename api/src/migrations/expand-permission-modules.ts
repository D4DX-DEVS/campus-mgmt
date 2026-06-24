/**
 * Expand legacy permission grants to the new fine-grained modules.
 *
 * Historically the `classes` module guarded exams, marks, LMS and transport
 * routes; `accounting`/`fees` guarded income; `attendance` guarded leave
 * requests; staff-leave review and homework had no module at all. Route
 * guards now point at dedicated modules (exams, marks, lms, transport_routes,
 * promotions, designations, income, leave_requests, homework), so any user,
 * membership or custom role that held the old grants must receive the
 * equivalent new grants — otherwise their effective access silently shrinks.
 *
 * Expansion map (merge, never overwrite):
 *   classes[a...]            → exams, marks, lms, transport_routes  (same actions)
 *   students includes update → promotions ['read', 'update']
 *   staff[a...]              → designations (same actions)
 *   accounting ∪ fees        → income (union of actions)
 *   attendance[a...]         → leave_requests (same actions)
 *   teacher (base) role      → homework CRUD
 *
 * Idempotent: merging the same actions twice is a no-op.
 *
 * Usage:
 *   ts-node src/migrations/expand-permission-modules.ts [--dry-run]
 */
import * as mongoose from 'mongoose';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { User } from '../models/User';
import { OrgMembership } from '../models/OrgMembership';
import { Role } from '../models/Role';

const DRY_RUN = process.argv.includes('--dry-run');

type Perm = { module: string; actions: string[] };

const ALL_ACTIONS = ['create', 'read', 'update', 'delete'];

/** Merge `actions` into the entry for `module`, creating it if missing. Returns true if anything changed. */
function mergeModule(perms: Perm[], module: string, actions: string[]): boolean {
  if (!actions.length) return false;
  const existing = perms.find((p) => p.module === module);
  if (!existing) {
    perms.push({ module, actions: [...new Set(actions)] });
    return true;
  }
  let changed = false;
  for (const a of actions) {
    if (!existing.actions.includes(a)) {
      existing.actions.push(a);
      changed = true;
    }
  }
  return changed;
}

/** Apply the expansion map to a permissions array (mutates). Returns true if anything changed. */
function expand(perms: Perm[], baseRole?: string): boolean {
  let changed = false;
  const actionsOf = (module: string): string[] =>
    perms.find((p) => p.module === module)?.actions ?? [];

  // classes → exams, marks, lms, transport_routes
  const classActions = actionsOf('classes');
  if (classActions.length) {
    for (const target of ['exams', 'marks', 'lms', 'transport_routes']) {
      if (mergeModule(perms, target, classActions)) changed = true;
    }
  }

  // students:update → promotions read+update
  if (actionsOf('students').includes('update')) {
    if (mergeModule(perms, 'promotions', ['read', 'update'])) changed = true;
  }

  // staff → designations
  const staffActions = actionsOf('staff');
  if (staffActions.length) {
    if (mergeModule(perms, 'designations', staffActions)) changed = true;
  }

  // accounting ∪ fees → income
  const incomeActions = [...new Set([...actionsOf('accounting'), ...actionsOf('fees')])];
  if (incomeActions.length) {
    if (mergeModule(perms, 'income', incomeActions)) changed = true;
  }

  // attendance → leave_requests
  const attendanceActions = actionsOf('attendance');
  if (attendanceActions.length) {
    if (mergeModule(perms, 'leave_requests', attendanceActions)) changed = true;
  }

  // teachers keep homework rights they implicitly had
  if (baseRole === 'teacher') {
    if (mergeModule(perms, 'homework', ALL_ACTIONS)) changed = true;
  }

  return changed;
}

async function main() {
  const mongoURI = process.env.MONGODB_URI;
  if (!mongoURI) {
    console.error('\n❌  MONGODB_URI is not set.');
    process.exit(1);
  }

  await mongoose.connect(mongoURI);
  console.log(`\n🔌  Connected to MongoDB${DRY_RUN ? '  (dry-run)' : ''}`);

  let rolesChanged = 0;
  let usersChanged = 0;
  let membershipsChanged = 0;

  // 1. Custom (non-system) roles — system roles are refreshed by seedSystemRoles().
  const roles = await Role.find({ isSystem: { $ne: true } });
  for (const role of roles) {
    const perms = (role.permissions || []) as Perm[];
    if (expand(perms, role.baseRole)) {
      rolesChanged++;
      console.log(`  role        ${role.name} (${role._id})`);
      if (!DRY_RUN) {
        role.markModified('permissions');
        await role.save();
      }
    }
  }

  // 2. User permission snapshots (manual grants + legacy users without roleId).
  const users = await User.find({ 'permissions.0': { $exists: true } });
  for (const user of users) {
    const perms = (user.permissions || []) as Perm[];
    if (expand(perms, user.role)) {
      usersChanged++;
      console.log(`  user        ${user.name} (${user.mobile})`);
      if (!DRY_RUN) {
        user.markModified('permissions');
        await user.save();
      }
    }
  }

  // 3. OrgMembership permission snapshots.
  const memberships = await OrgMembership.find({ 'permissions.0': { $exists: true } });
  for (const m of memberships) {
    const perms = (m.permissions || []) as Perm[];
    if (expand(perms, m.role)) {
      membershipsChanged++;
      console.log(`  membership  user=${m.userId} org=${m.organizationId}`);
      if (!DRY_RUN) {
        m.markModified('permissions');
        await m.save();
      }
    }
  }

  console.log(`\n✅  ${DRY_RUN ? 'Would update' : 'Updated'}: ${rolesChanged} roles, ${usersChanged} users, ${membershipsChanged} memberships.\n`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
