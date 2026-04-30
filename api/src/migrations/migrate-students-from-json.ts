/**
 * Migration Script: Import Students from JSON file
 *
 * Reads csvjson.json and creates Student records in MongoDB.
 * - Auto-generates admissionNo using the same pattern as the API
 *   (className + divisionName + first-4-digits-of-academicYear + 0001...)
 * - Missing or invalid Date of Birth → defaults to 2010-01-01
 * - Collects and reports failed/skipped records at the end
 *
 * Usage:
 *   npx ts-node src/migrations/migrate-students-from-json.ts
 *
 * Optional: dry-run (no writes) – pass --dry-run flag
 *   npx ts-node src/migrations/migrate-students-from-json.ts --dry-run
 */

import * as mongoose from 'mongoose';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { Student } from '../models/Student';
import { Class } from '../models/Class';
import { Branch } from '../models/Branch';

// ── Types ──────────────────────────────────────────────────────────────────────

interface JsonStudent {
  'Admission No': string;
  'Full Name': string;
  'Class': string;
  'Division': string;
  'Branch': string;
  'Date of Birth': string;
  'Gender': string;
  'Date of Admission': string;
  "Father's Name": string;
  'Country Code': number | string;
  "Father's Phone": number | string;
  "Father's Job&Company": string;
  "Father's Email": string;
  'Address': string;
  "Mother's Name": string;
  'Country Code__1': number | string;
  "Mother's Phone": number | string;
  "Mother's Mail": string;
  "Mother's Job&Company": string;
  'Transport Type': string;
  'Transport Route': string;
  'isStaff Child': string;
}

interface FailedRecord {
  index: number;
  name: string;
  reason: string;
  data: Partial<JsonStudent>;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const DEFAULT_DOB = new Date('2010-01-01T00:00:00.000Z');

/**
 * Parse DD/MM/YYYY or D/M/YYYY strings into a Date.
 * Returns null if the string is empty or cannot be parsed.
 */
function parseDDMMYYYY(raw: string): Date | null {
  if (!raw || !raw.trim()) return null;
  const clean = raw.trim();
  const parts = clean.split('/');
  if (parts.length !== 3) return null;
  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1; // JS months are 0-based
  const year = parseInt(parts[2], 10);
  if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
  const d = new Date(year, month, day);
  if (isNaN(d.getTime())) return null;
  return d;
}

/** Normalise transport type from JSON to Student schema enum */
function parseTransport(raw: string): 'school' | 'own' | 'none' {
  const lower = (raw || '').toLowerCase().trim();
  if (lower.includes('school')) return 'school';
  if (lower.includes('own')) return 'own';
  return 'none';
}

/** Normalise gender to schema enum */
function parseGender(raw: string): 'male' | 'female' | null {
  const lower = (raw || '').toLowerCase().trim();
  if (lower === 'male') return 'male';
  if (lower === 'female') return 'female';
  return null;
}

/** Build a phone string from country code + local number */
function buildPhone(countryCode: number | string, phone: number | string): string {
  const cc = String(countryCode || '').replace(/\D/g, '').trim();
  // Remove all non-digit/space chars then collapse spaces
  const local = String(phone || '').replace(/[^\d\s]/g, '').replace(/\s+/g, '').trim();
  if (!local) return '';
  if (!cc) return local;
  return `+${cc}${local}`;
}

/**
 * Generate the next unused admission number for a given class doc + division name.
 * Keeps an in-memory counter (pendingCounts) so that admission numbers don't
 * collide between records processed in the same migration run.
 */
async function generateAdmissionNo(
  classDoc: { name: string; academicYear: string },
  divisionName: string,
  pendingCounts: Map<string, number>
): Promise<string> {
  const classNamePart = classDoc.name.replace(/\s+/g, '').toUpperCase();
  const divisionPart = divisionName && divisionName.trim() ? divisionName.trim().toUpperCase() : '';
  const yearPart = String(classDoc.academicYear).replace(/[^0-9]/g, '').substring(0, 4);
  const prefix = `${classNamePart}${divisionPart}${yearPart}`;

  // Find highest DB sequence for this prefix
  const existing = await Student.find(
    { admissionNo: { $regex: `^${prefix}\\d+$` } },
    { admissionNo: 1 }
  ).lean();

  let maxSeq = 0;
  for (const s of existing) {
    const numPart = s.admissionNo.slice(prefix.length);
    const num = parseInt(numPart, 10);
    if (!isNaN(num) && num > maxSeq) maxSeq = num;
  }

  // Also account for numbers already assigned in this run (in memory)
  const inMemoryMax = pendingCounts.get(prefix) ?? 0;
  const startSeq = Math.max(maxSeq, inMemoryMax) + 1;

  pendingCounts.set(prefix, startSeq);
  return `${prefix}${String(startSeq).padStart(4, '0')}`;
}

// ── Main ───────────────────────────────────────────────────────────────────────

async function migrate() {
  const isDryRun = process.argv.includes('--dry-run');
  if (isDryRun) console.log('🔍  DRY-RUN mode — no records will be written.\n');

  const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/d4mediacampus';
  console.log('Connecting to MongoDB...');
  await mongoose.connect(mongoURI);
  console.log('Connected.\n');

  // ── Load JSON ──────────────────────────────────────────────────────────────
  const jsonPath = path.resolve(__dirname, '../../csvjson.json');
  if (!fs.existsSync(jsonPath)) {
    console.error(`JSON file not found at: ${jsonPath}`);
    process.exit(1);
  }
  const rawData: JsonStudent[] = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  console.log(`Loaded ${rawData.length} records from JSON.\n`);

  // ── Cache branches & classes ───────────────────────────────────────────────
  const branchCache = new Map<string, any>();   // branchName → Branch doc
  const classCache  = new Map<string, any>();   // `${branchId}::${className}` → Class doc

  const getAllBranches = async () => {
    const all = await Branch.find({}).lean();
    for (const b of all) {
      branchCache.set(b.name.trim().toLowerCase(), b);
    }
  };

  const getClass = async (branchId: string, className: string): Promise<any | null> => {
    const key = `${branchId}::${className.trim().toLowerCase()}`;
    if (classCache.has(key)) return classCache.get(key);
    const doc = await Class.findOne({
      branchId,
      name: { $regex: new RegExp(`^${className.trim()}$`, 'i') }
    }).lean();
    if (doc) classCache.set(key, doc);
    return doc || null;
  };

  await getAllBranches();

  // ── Process records ────────────────────────────────────────────────────────
  const failed: FailedRecord[] = [];
  const succeeded: string[] = [];
  const skipped: { index: number; name: string; reason: string }[] = [];

  // Per-prefix sequence tracker to avoid duplicate admissionNo within this run
  const pendingCounts = new Map<string, number>();

  for (let i = 0; i < rawData.length; i++) {
    const row = rawData[i];
    const name = (row['Full Name'] || '').trim();
    const rowLabel = `[${i + 1}] "${name}"`;

    try {
      // ── 1. Resolve Branch ────────────────────────────────────────────────
      const branchNameRaw = (row['Branch'] || '').trim();
      const branch = branchCache.get(branchNameRaw.toLowerCase());
      if (!branch) {
        failed.push({
          index: i + 1, name, reason: `Branch not found in DB: "${branchNameRaw}"`, data: row
        });
        console.warn(`  FAIL  ${rowLabel} — Branch not found: "${branchNameRaw}"`);
        continue;
      }

      // ── 2. Resolve Class ─────────────────────────────────────────────────
      const classNameRaw = (row['Class'] || '').trim();
      const classDoc = await getClass(branch._id.toString(), classNameRaw);
      if (!classDoc) {
        failed.push({
          index: i + 1, name, reason: `Class not found in DB: "${classNameRaw}" (branch: "${branchNameRaw}")`, data: row
        });
        console.warn(`  FAIL  ${rowLabel} — Class not found: "${classNameRaw}" in branch "${branchNameRaw}"`);
        continue;
      }

      // ── 3. Check duplicate (same name + class + branch already in DB) ────
      const existingCheck = await Student.findOne({
        name: { $regex: new RegExp(`^${name}$`, 'i') },
        classId: classDoc._id,
        branchId: branch._id
      }).lean();
      if (existingCheck) {
        skipped.push({ index: i + 1, name, reason: `Already exists (admissionNo: ${existingCheck.admissionNo})` });
        console.log(`  SKIP  ${rowLabel} — already exists (${existingCheck.admissionNo})`);
        continue;
      }

      // ── 4. Parse dates ───────────────────────────────────────────────────
      let dateOfBirth = parseDDMMYYYY(String(row['Date of Birth'] || ''));
      let dobDefaulted = false;
      if (!dateOfBirth) {
        dateOfBirth = DEFAULT_DOB;
        dobDefaulted = true;
      }

      let dateOfAdmission = parseDDMMYYYY(String(row['Date of Admission'] || ''));
      if (!dateOfAdmission) {
        dateOfAdmission = new Date(); // today as fallback
      }

      // ── 5. Gender ────────────────────────────────────────────────────────
      const gender = parseGender(row['Gender']);
      if (!gender) {
        failed.push({
          index: i + 1, name, reason: `Invalid or missing gender: "${row['Gender']}"`, data: row
        });
        console.warn(`  FAIL  ${rowLabel} — invalid gender: "${row['Gender']}"`);
        continue;
      }

      // ── 6. Build phone numbers ───────────────────────────────────────────
      const fatherPhone = buildPhone(row['Country Code'], row["Father's Phone"]);
      const motherPhone = buildPhone(row['Country Code__1'], row["Mother's Phone"]);

      // ── 7. Generate admission number ─────────────────────────────────────
      const divisionName = (row['Division'] || '').trim();
      const admissionNo = await generateAdmissionNo(classDoc, divisionName, pendingCounts);

      // ── 8. Transport ─────────────────────────────────────────────────────
      const transport = parseTransport(row['Transport Type']);
      const transportRoute = (row['Transport Route'] || '').trim() || undefined;

      // ── 9. isStaffChild ──────────────────────────────────────────────────
      const isStaffChild = (row['isStaff Child'] || '').trim().toUpperCase() === 'YES';

      // ── 10. Assemble student document ────────────────────────────────────
      const studentData: any = {
        admissionNo,
        name,
        classId: classDoc._id,
        class: classDoc.name,
        section: divisionName || '',
        dateOfBirth,
        dateOfAdmission,
        gender,
        fatherName: (row["Father's Name"] || '').trim() || undefined,
        fatherPhone: fatherPhone || undefined,
        fatherEmail: (row["Father's Email"] || '').trim().toLowerCase() || undefined,
        fatherJobCompany: (row["Father's Job&Company"] || '').trim() || undefined,
        motherName: (row["Mother's Name"] || '').trim() || undefined,
        motherPhone: motherPhone || undefined,
        motherEmail: (row["Mother's Mail"] || '').trim().toLowerCase() || undefined,
        motherJobCompany: (row["Mother's Job&Company"] || '').trim() || undefined,
        address: (row['Address'] || '').trim(),
        transport,
        transportRoute,
        isStaffChild,
        status: 'active',
        branchId: branch._id,
        organizationId: classDoc.organizationId
      };

      // ── 11. Save ─────────────────────────────────────────────────────────
      if (!isDryRun) {
        const student = new Student(studentData);
        await student.save();
      }

      const dobNote = dobDefaulted ? ' (DOB defaulted to 2010-01-01)' : '';
      console.log(`  OK    ${rowLabel} → ${admissionNo}${dobNote}`);
      succeeded.push(`${name} → ${admissionNo}`);

    } catch (err: any) {
      failed.push({
        index: i + 1, name, reason: err?.message || String(err), data: row
      });
      console.error(`  ERROR ${rowLabel} — ${err?.message || err}`);
    }
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════');
  console.log(`  MIGRATION SUMMARY${isDryRun ? ' (DRY RUN)' : ''}`);
  console.log('══════════════════════════════════════════════════════════');
  console.log(`  Total records   : ${rawData.length}`);
  console.log(`  ✓  Created      : ${succeeded.length}`);
  console.log(`  ⚠  Skipped      : ${skipped.length}`);
  console.log(`  ✗  Failed       : ${failed.length}`);

  if (skipped.length > 0) {
    console.log('\n── SKIPPED (already exist) ───────────────────────────────');
    skipped.forEach(s => console.log(`  [${s.index}] ${s.name}: ${s.reason}`));
  }

  if (failed.length > 0) {
    console.log('\n── FAILED RECORDS ────────────────────────────────────────');
    failed.forEach(f => {
      console.log(`  [${f.index}] ${f.name}`);
      console.log(`       Reason  : ${f.reason}`);
      console.log(`       Class   : ${(f.data as any)['Class']} | Branch: ${(f.data as any)['Branch']}`);
    });

    // Write failed records to file for review
    const failedPath = path.resolve(__dirname, '../../../../migration-failed-students.json');
    fs.writeFileSync(failedPath, JSON.stringify(failed, null, 2), 'utf-8');
    console.log(`\n  Failed records saved to: migration-failed-students.json`);
  }

  console.log('══════════════════════════════════════════════════════════\n');

  await mongoose.disconnect();
  console.log('Done.');
}

migrate().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
