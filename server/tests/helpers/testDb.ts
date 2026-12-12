import fsPromises from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { createInMemoryMongooseHarness } from './mockMongooseStore';

let harness: ReturnType<typeof createInMemoryMongooseHarness> | null = null;
let usingRealMongo = false;

export async function startTestDatabase(): Promise<void> {
  const externalUri = process.env.TEST_MONGODB_URI;
  if (externalUri) {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(externalUri);
    }
    usingRealMongo = true;
    return;
  }

  usingRealMongo = false;
  harness = createInMemoryMongooseHarness();
}

export async function clearTestDatabase(): Promise<void> {
  if (usingRealMongo && mongoose.connection.readyState === 1) {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key]?.deleteMany({});
    }
    return;
  }

  harness?.clear();
}

export async function stopTestDatabase(): Promise<void> {
  if (usingRealMongo && mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  harness?.restore();
  harness = null;

  const testStorageDir = process.env.STORAGE_LOCAL_DIR;
  if (testStorageDir) {
    await fsPromises.rm(path.resolve(testStorageDir), { recursive: true, force: true });
  }
}
