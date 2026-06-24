/**
 * Backfill OrgMembership rows from existing users.
 *
 * For every non-platform_admin user that has an organizationId, this ensures a
 * matching OrgMembership row exists (mirroring their current role / branch /
 * permissions). This makes the multi-org model fully backward compatible:
 * existing single-org users keep working exactly as before, and additional org
 * access can later be granted by adding more OrgMembership rows.
 *
 * Idempotent: re-running only creates missing rows; existing rows are left as-is
 * unless --sync is passed (which also refreshes role/branch/permissions of the
 * home-org membership to match the user document).
 *
 * Usage:
 *   ts-node src/migrations/backfill-org-memberships.ts [--dry-run] [--sync]
 */
import * as mongoose from 'mongoose';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { User } from '../models/User';
import { OrgMembership } from '../models/OrgMembership';

const DRY_RUN = process.argv.includes('--dry-run');
const SYNC = process.argv.includes('--sync');

async function main() {
  const mongoURI = process.env.MONGODB_URI;
  if (!mongoURI) {
    console.error('\n❌  MONGODB_URI is not set.');
    process.exit(1);
  }

  await mongoose.connect(mongoURI);
  console.log(`\n🔌  Connected to MongoDB${DRY_RUN ? '  (dry-run)' : ''}`);

  const users = await User.find({
    role: { $ne: 'platform_admin' },
    organizationId: { $ne: null },
  }).lean();

  console.log(`👥  ${users.length} non-platform users with an organization`);

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const user of users as any[]) {
    if (!user.organizationId) {
      skipped++;
      continue;
    }

    const existing = await OrgMembership.findOne({
      userId: user._id,
      organizationId: user.organizationId,
    });

    if (!existing) {
      if (!DRY_RUN) {
        await OrgMembership.create({
          userId: user._id,
          organizationId: user.organizationId,
          role: user.role,
          branchId: user.branchId,
          permissions: user.permissions || [],
          status: user.status === 'inactive' ? 'inactive' : 'active',
        });
      }
      created++;
      console.log(`  +  membership for ${user.name} (${user.email}) → org ${user.organizationId}`);
    } else if (SYNC) {
      if (!DRY_RUN) {
        existing.role = user.role;
        existing.branchId = user.branchId;
        existing.permissions = user.permissions || [];
        await existing.save();
      }
      updated++;
    } else {
      skipped++;
    }
  }

  console.log(`\n✅  Done. created=${created} updated=${updated} skipped=${skipped}${DRY_RUN ? '  (dry-run, nothing written)' : ''}`);

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error('\n❌  Backfill failed:', err);
  process.exit(1);
});
