/**
 * Makes admission numbers and employee IDs unique per school, and route codes and book codes unique
 * per branch, instead of unique across every school in the database.
 *
 * Usage: npm run migrate:per-school-indexes            (shows what would change)
 *        npm run migrate:per-school-indexes -- --apply
 *
 * The new index is created before the old one is dropped, so duplicates are never possible, and
 * creating it fails without changing anything if the data already holds duplicates. Safe to run
 * again; do so if an older version of the API has been started since, as that recreates the old index.
 */
import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import { Student } from '../models/Student';
import { Staff } from '../models/Staff';
import { TransportRoute } from '../models/TransportRoute';
import { TextBook } from '../models/TextBook';

const CHANGES: Array<{ model: mongoose.Model<any>; scope: string; field: string }> = [
  { model: Student, scope: 'organizationId', field: 'admissionNo' },
  { model: Staff, scope: 'organizationId', field: 'employeeId' },
  { model: TransportRoute, scope: 'branchId', field: 'routeCode' },
  { model: TextBook, scope: 'branchId', field: 'bookCode' }
];

async function run() {
  const apply = process.argv.includes('--apply');
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false });

  for (const { model, scope, field } of CHANGES) {
    const collection = model.collection;
    const indexes = await collection.indexes();
    const hasNew = indexes.some((i: any) => i.unique && JSON.stringify(i.key) === JSON.stringify({ [scope]: 1, [field]: 1 }));
    const old = indexes.find((i: any) => i.unique && JSON.stringify(i.key) === JSON.stringify({ [field]: 1 }));

    if (!hasNew) {
      console.log(`${collection.collectionName}: ${apply ? 'creating' : 'would create'} unique ${scope} + ${field}`);
      if (apply) await collection.createIndex({ [scope]: 1, [field]: 1 }, { unique: true });
    }
    if (old) {
      console.log(`${collection.collectionName}: ${apply ? 'dropping' : 'would drop'} unique ${field}`);
      if (apply) await collection.dropIndex(old.name as string);
    }
    if (hasNew && !old) console.log(`${collection.collectionName}: already up to date`);
  }
  await mongoose.disconnect();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
