import fs from 'node:fs';
import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;

/**
 * Connects to MongoDB. Without MONGO_URI in development, an embedded MongoDB
 * (mongodb-memory-server) is started with its data persisted in storage/devdb.
 */
export async function connectDB() {
  let uri = env.mongoUri;

  if (!uri) {
    if (env.isProd) throw new Error('MONGO_URI is required in production');
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    fs.mkdirSync(env.paths.devDb, { recursive: true });
    memoryServer = await MongoMemoryServer.create({
      // First start (binary unpacking, antivirus scan) can be slow on Windows: allow up to 60 s.
      instance: { dbPath: env.paths.devDb, storageEngine: 'wiredTiger', port: 27027, launchTimeout: 60000 },
    });
    uri = memoryServer.getUri('meshop');
    console.log(`[db] Embedded dev MongoDB started (${uri})`);
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log('[db] MongoDB connected');
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop({ doCleanup: false });
}
