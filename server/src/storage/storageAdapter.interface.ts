import type { Readable } from 'node:stream';

export interface StoredFileMeta {
  storageKey: string;
  byteSize: number;
}

export interface StorageAdapter {
  saveFromTempFile(tempFilePath: string, storageKey: string): Promise<StoredFileMeta>;
  saveBuffer(buffer: Buffer, storageKey: string): Promise<StoredFileMeta>;
  openReadStream(storageKey: string): Readable;
  delete(storageKey: string): Promise<void>;
  exists(storageKey: string): Promise<boolean>;
}
