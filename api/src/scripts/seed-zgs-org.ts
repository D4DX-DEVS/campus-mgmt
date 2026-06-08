/**
 * Seed / upsert: Zenithia Global School (ZGS) organization + its primary domain
 * mapping for the public website (Phase 2 of the Zenithia integration).
 *
 * SAFE & IDEMPOTENT:
 *  - Matches the org by its unique `code` (ZGS). Re-running UPDATES the same
 *    document; it never creates duplicates and never touches other orgs.
 *  - Generates a `publicApiKey` only if one is not already set.
 *  - Upserts a single DomainMapping for zenithiaglobalschool.com as **DORMANT**
 *    (`status: 'pending_verification'`). Domain resolution only matches
 *    `status: 'active'`, so this row has ZERO effect on the live site until an
 *    explicit cutover flips it to active. It never repoints DNS by itself
 *    (Netlify provisioning happens only via the /api/domains routes, not here).
 *
 * Usage:  cd api && npx ts-node src/scripts/seed-zgs-org.ts
 *
 * NOTE: This writes to whatever MONGODB_URI points to (currently the live
 * Atlas cluster). Only run it intentionally.
 */

import * as mongoose from 'mongoose';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as crypto from 'crypto';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { Organization } from '../models/Organization';
import { DomainMapping } from '../models/DomainMapping';

const ZGS_CODE = 'ZGS';
const ZGS_DOMAIN = 'zenithiaglobalschool.com';

// Branding mirrors the current Zenithia hardcoded palette.
const ZGS = {
  name: 'Zenithia Global School',
  code: ZGS_CODE,
  address: 'Zenithia Global School Campus',
  phone: '+91 0000000000',
  email: 'info@zenithiaglobalschool.com',
  website: `https://${ZGS_DOMAIN}`,
  status: 'active' as const,
  currency: 'INR',
  currencySymbol: '₹',
  country: 'India',

  // Branding / theme
  pageTitle: 'Zenithia Global School — Excellence, Leadership & Success',
  tagline: 'Excellence, Leadership & Success',
  primaryColor: '#6E1E3C',
  secondaryColor: '#5a1831',
  accentColor: '#C6A875',
  bgColor: '#ffffff',
  textColor: '#1c1117',
  themePreset: 1,
  metaDescription:
    'Zenithia Global School — nurturing excellence, leadership and success through holistic, values-based education.',
  websiteEnabled: true,
};

async function run() {
  const mongoURI = process.env.MONGODB_URI;
  if (!mongoURI) {
    console.error('❌ MONGODB_URI is not set in api/.env');
    process.exit(1);
  }

  console.log(`→ Connecting to MongoDB (${mongoURI.replace(/\/\/[^@]*@/, '//***@')}) ...`);
  await mongoose.connect(mongoURI);
  console.log('✔ Connected');

  // 1) Upsert the organization (match by unique code).
  let org = await Organization.findOne({ code: ZGS_CODE });
  if (org) {
    console.log(`• Existing ZGS org found: ${org._id}. Updating branding/theme (non-destructive).`);
    org.set({
      name: ZGS.name,
      website: ZGS.website,
      pageTitle: ZGS.pageTitle,
      tagline: ZGS.tagline,
      primaryColor: ZGS.primaryColor,
      secondaryColor: ZGS.secondaryColor,
      accentColor: ZGS.accentColor,
      bgColor: ZGS.bgColor,
      textColor: ZGS.textColor,
      themePreset: ZGS.themePreset,
      metaDescription: ZGS.metaDescription,
      websiteEnabled: ZGS.websiteEnabled,
    });
  } else {
    console.log('• No ZGS org — creating a new one.');
    org = new Organization(ZGS);
  }

  // Generate a public API key only if missing.
  if (!org.publicApiKey) {
    org.publicApiKey = `pk_${crypto.randomBytes(24).toString('hex')}`;
    console.log('• Generated new publicApiKey.');
  } else {
    console.log('• publicApiKey already present — left unchanged.');
  }

  await org.save();
  console.log(`✔ Organization saved: ${org._id}`);

  // 2) Upsert the primary domain mapping as DORMANT (pending_verification).
  //    Resolution only matches status:'active', so this never touches the live
  //    site until an explicit cutover. We never downgrade an existing active row.
  const existingDomain = await DomainMapping.findOne({ domain: ZGS_DOMAIN });
  if (existingDomain) {
    existingDomain.set({
      organizationId: org._id,
      domainType: 'custom',
      isPrimary: true,
      // status left untouched on existing rows (don't disrupt a live cutover).
    });
    await existingDomain.save();
    console.log(`✔ DomainMapping updated: ${ZGS_DOMAIN} -> ${org._id} (status: ${existingDomain.status})`);
  } else {
    const dm = new DomainMapping({
      domain: ZGS_DOMAIN,
      domainType: 'custom',
      organizationId: org._id,
      isPrimary: true,
      status: 'pending_verification',
    });
    await dm.save();
    console.log(`✔ DomainMapping created (DORMANT, pending_verification): ${ZGS_DOMAIN} -> ${org._id}`);
  }

  console.log('\n===== ZGS SEED SUMMARY =====');
  console.log(`Organization _id : ${org._id}`);
  console.log(`code             : ${org.code}`);
  console.log(`websiteEnabled   : ${org.websiteEnabled}`);
  console.log(`publicApiKey     : ${org.publicApiKey}`);
  console.log(`primary domain   : ${ZGS_DOMAIN}`);
  console.log('============================\n');

  await mongoose.disconnect();
  console.log('✔ Done. Disconnected.');
}

run().catch(async (err) => {
  console.error('❌ Seed failed:', err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
