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
  // readyState: 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting.
  // Only reuse a connection that is actually live; a cached handle whose socket
  // has dropped (common with Next.js dev hot-reload / serverless cold paths)
  // would otherwise let model operations buffer until they time out.
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  const mongoUri = uri ?? process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI is not set. Provide it via env or pass a uri argument.');
  }

  // If the previous connection is fully gone, discard the stale promise so we
  // open a fresh one instead of awaiting a settled-but-dead handshake.
  if (mongoose.connection.readyState === 0 && cached.conn) {
    cached.conn = null;
    cached.promise = null;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(mongoUri, {
        // Read-mostly SSR workload; keep the pool small.
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 8000,
      })
      .catch((err) => {
        // Don't cache a rejected promise — let the next call retry.
        cached.promise = null;
        throw err;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
