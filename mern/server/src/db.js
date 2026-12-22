import mongoose from 'mongoose';
import { config } from './config.js';

let memoryServer = null;

/** Connects to MONGODB_URI, or starts a throw-away in-memory MongoDB when USE_MEMORY_DB=true (demo / tests). */
export async function connectDb(uri = config.mongoUri) {
  let target = uri;
  if (!target) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    target = memoryServer.getUri('signalmap');
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(target, { serverSelectionTimeoutMS: 8000 });
  return { inMemory: Boolean(memoryServer) };
}

export async function disconnectDb() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
