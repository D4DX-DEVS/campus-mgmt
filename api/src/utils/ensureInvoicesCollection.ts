import mongoose from 'mongoose';

/**
 * Leftover empty collections from retired modules. None of these have a
 * current Mongoose model. Renaming one to `invoices` does not increase the
 * Atlas collection count (M0 cap is 500 per cluster).
 */
const RECLAIMABLE_EMPTY_COLLECTIONS = [
  'galleryalbums',
  'questionpapers',
  'lessonplans',
  'lessonplancomments',
  'examquestions',
  'formassignments',
  'onlineexams',
  'circulars',
  'examattempts',
  'ceconfigs',
] as const;

const isAtlasCollectionLimitError = (error: any) => {
  const message = String(error?.message || error?.errmsg || error?.errorResponse?.errmsg || '');
  return error?.code === 8000 && /cannot create a new collection/i.test(message);
};

export const ensureInvoicesCollection = async () => {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB is not connected');
  }

  const existing = await db.listCollections({ name: 'invoices' }).toArray();
  if (existing.length > 0) return;

  try {
    await db.createCollection('invoices');
    return;
  } catch (error: any) {
    if (!isAtlasCollectionLimitError(error)) {
      throw error;
    }

    for (const name of RECLAIMABLE_EMPTY_COLLECTIONS) {
      const leftover = await db.listCollections({ name }).toArray();
      if (leftover.length === 0) continue;

      const count = await db.collection(name).estimatedDocumentCount();
      if (count > 0) continue;

      await db.collection(name).rename('invoices');
      console.warn(
        `Atlas collection limit reached. Reclaimed empty leftover collection "${name}" as "invoices".`
      );
      return;
    }

    throw error;
  }
};

export const logInvoiceError = (label: string, error: any) => {
  console.error(label, {
    name: error?.name,
    message: error?.message,
    code: error?.code,
    codeName: error?.codeName,
    errmsg: error?.errorResponse?.errmsg,
    stack: error?.stack,
  });
};
