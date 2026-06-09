/**
 * One-time script: insert DomainMapping for zenithiaglobalschool.com → ZGS org.
 * Safe to re-run (idempotent upsert).
 *
 * Usage:  ts-node src/scripts/seed-zgs-domain.ts [--dry-run]
 */
import * as mongoose from 'mongoose';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { DomainMapping } from '../models/DomainMapping';
import { User } from '../models/User';

const DRY_RUN = process.argv.includes('--dry-run');
const DOMAIN = 'zenithiaglobalschool.com';
const ORG_ID = '6a26933b53e5327d023434b3';

async function main() {
  const mongoURI = process.env.MONGODB_URI;
  if (!mongoURI) { console.error('MONGODB_URI not set'); process.exit(1); }

  await mongoose.connect(mongoURI);
  console.log(`🔌 Connected${DRY_RUN ? ' (dry-run)' : ''}`);

  const existing = await DomainMapping.findOne({ domain: DOMAIN });
  if (existing) {
    console.log(`ℹ️  DomainMapping for ${DOMAIN} already exists:`, String(existing._id), '→ status:', existing.status);
    await mongoose.disconnect(); process.exit(0);
  }

  // Find a platform admin to use as createdBy (optional attribution)
  const admin = await User.findOne({ role: 'platform_admin' }).select('_id').lean() as any;
  const createdBy = admin?._id;

  console.log(`➕  Will create: ${DOMAIN} → org ${ORG_ID} (createdBy: ${createdBy || 'omitted'})`);

  if (!DRY_RUN) {
    const doc = await DomainMapping.create({
      domain: DOMAIN,
      domainType: 'custom',
      organizationId: new mongoose.Types.ObjectId(ORG_ID),
      isPrimary: true,
      sslStatus: 'pending',
      status: 'active',
      ...(createdBy ? { createdBy } : {}),
    });
    console.log(`✅  Created DomainMapping _id: ${doc._id}`);
  } else {
    console.log('✅  Dry-run complete — nothing written.');
  }

  await mongoose.disconnect();
  process.exit(0);
}

main().catch(e => { console.error('❌', e); process.exit(1); });
