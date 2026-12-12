import { env } from '../config/env';
import { LocalPrivateStorageAdapter } from './localStorage.adapter';
import type { StorageAdapter } from './storageAdapter.interface';

let storageInstance: StorageAdapter | null = null;

export function getStorageAdapter(): StorageAdapter {
  if (!storageInstance) {
    storageInstance = new LocalPrivateStorageAdapter(env.STORAGE_LOCAL_DIR);
  }
  return storageInstance;
}

export type { StorageAdapter, StoredFileMeta } from './storageAdapter.interface';
