import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { ERROR_CODES } from '../constants/errorCodes';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/appError';
import type { StorageAdapter, StoredFileMeta } from './storageAdapter.interface';

export class LocalPrivateStorageAdapter implements StorageAdapter {
  private readonly rootDir: string;

  constructor(storageDir: string) {
    this.rootDir = path.resolve(storageDir);
  }

  private resolveSafePath(storageKey: string): string {
    if (!storageKey || storageKey.includes('\0')) {
      throw new AppError('Invalid storage reference', {
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.BAD_REQUEST,
      });
    }

    const sanitizedKey = storageKey.replace(/\\/g, '/');
    if (sanitizedKey.startsWith('/') || sanitizedKey.includes('..')) {
      throw new AppError('Unsafe storage path rejected', {
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.BAD_REQUEST,
      });
    }

    const resolved = path.resolve(this.rootDir, sanitizedKey);
    const rootWithSep = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;

    if (resolved !== this.rootDir && !resolved.startsWith(rootWithSep)) {
      throw new AppError('Path traversal rejected', {
        statusCode: HTTP_STATUS.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
      });
    }

    return resolved;
  }

  async saveFromTempFile(tempFilePath: string, storageKey: string): Promise<StoredFileMeta> {
    const destPath = this.resolveSafePath(storageKey);
    await fsPromises.mkdir(path.dirname(destPath), { recursive: true });

    try {
      await fsPromises.rename(tempFilePath, destPath);
    } catch (error) {
      // Cross-device rename fallback (EXDEV)
      if ((error as NodeJS.ErrnoException)?.code === 'EXDEV') {
        await fsPromises.copyFile(tempFilePath, destPath);
        await fsPromises.unlink(tempFilePath).catch(() => undefined);
      } else {
        throw error;
      }
    }

    const stats = await fsPromises.stat(destPath);
    return {
      storageKey,
      byteSize: stats.size,
    };
  }

  async saveBuffer(buffer: Buffer, storageKey: string): Promise<StoredFileMeta> {
    const destPath = this.resolveSafePath(storageKey);
    await fsPromises.mkdir(path.dirname(destPath), { recursive: true });
    await fsPromises.writeFile(destPath, buffer);
    return {
      storageKey,
      byteSize: buffer.byteLength,
    };
  }

  openReadStream(storageKey: string): Readable {
    const targetPath = this.resolveSafePath(storageKey);
    return fs.createReadStream(targetPath);
  }

  async delete(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    await fsPromises.unlink(targetPath).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') {
        throw err;
      }
    });
  }

  async exists(storageKey: string): Promise<boolean> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fsPromises.access(targetPath);
      return true;
    } catch {
      return false;
    }
  }
}
