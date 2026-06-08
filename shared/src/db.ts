import mongoose from 'mongoose';

/**
 * Cached Mongoose connection helper for serverless / Next.js SSR.
 *
 * Next.js (dev + serverless) re-evaluates modules frequently, which would
 * otherwise open a new MongoDB connection on every request / hot reload.
 * We cache the connection promise on the Node global so it is reused.
 *
 * Usage (web/ SSR):
 *   import { connectToDatabase } from '@campus/shared';
 *   await connectToDatabase();
 */

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const globalForMongoose = global as unknown as { _campusMongoose?: MongooseCache };

const cached: MongooseCache =
  globalForMongoose._campusMongoose ?? { conn: null, promise: null };

if (!globalForMongoose._campusMongoose) {
  globalForMongoose._campusMongoose = cached;
}

export async function connectToDatabase(uri?: string): Promise<typeof mongoose> {
  if (cached.conn) {
    return cached.conn;
  }

  const mongoUri = uri ?? process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI is not set. Provide it via env or pass a uri argument.');
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(mongoUri, {
      // Read-mostly SSR workload; keep the pool small.
      maxPoolSize: 5,
      bufferCommands: false,
    });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
