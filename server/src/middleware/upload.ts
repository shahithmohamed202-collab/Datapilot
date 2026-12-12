import crypto from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env';
import { ERROR_CODES } from '../constants/errorCodes';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/appError';

const tempUploadDir = path.resolve(env.STORAGE_LOCAL_DIR, 'tmp');

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(tempUploadDir, { recursive: true });
    cb(null, tempUploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ext === '.csv' || ext === '.xlsx' ? ext : '.upload';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

export const datasetUploadMiddleware = multer({
  storage,
  limits: {
    fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
    files: 1,
    fields: 10,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext === '.xls') {
      cb(
        new AppError(
          'Legacy binary .xls files are not supported. Please convert to .xlsx or .csv.',
          {
            statusCode: HTTP_STATUS.BAD_REQUEST,
            code: ERROR_CODES.UNSUPPORTED_FILE_FORMAT,
          },
        ),
      );
      return;
    }

    if (ext !== '.csv' && ext !== '.xlsx') {
      cb(
        new AppError(`Unsupported file extension "${ext || 'none'}". Allowed: .csv, .xlsx`, {
          statusCode: HTTP_STATUS.BAD_REQUEST,
          code: ERROR_CODES.UNSUPPORTED_FILE_FORMAT,
        }),
      );
      return;
    }

    cb(null, true);
  },
});

export async function cleanupTempFile(filePath?: string): Promise<void> {
  if (!filePath) return;
  await fsPromises.unlink(filePath).catch(() => undefined);
}
