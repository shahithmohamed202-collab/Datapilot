import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { TextDecoder } from 'node:util';
import { ERROR_CODES } from '../../constants/errorCodes';
import { HTTP_STATUS } from '../../constants/httpStatus';
import type { DatasetFormat } from '../../types/dataset.types';
import { AppError } from '../../utils/appError';

const ZIP_MAGIC_PREFIX = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const ZIP_EMPTY_MAGIC = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const OLE2_XLS_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

export function sanitizeOriginalFilename(rawName: string): string {
  const baseName = path.basename(rawName || 'dataset');
  const withoutControls = Array.from(baseName)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      return code < 32 || code === 127 ? '_' : ch;
    })
    .join('');
  const cleaned = withoutControls
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 200) || 'dataset';
}

export function detectExtensionFormat(filename: string): DatasetFormat {
  const ext = path.extname(filename).toLowerCase();

  if (ext === '.csv') return 'csv';
  if (ext === '.xlsx') return 'xlsx';
  if (ext === '.xls') {
    throw new AppError(
      'Legacy binary .xls format is not supported for security and streaming safety. Please save as .xlsx or .csv.',
      {
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.UNSUPPORTED_FILE_FORMAT,
      },
    );
  }

  throw new AppError(`Unsupported file extension "${ext || 'none'}". Allowed formats: .csv, .xlsx`, {
    statusCode: HTTP_STATUS.BAD_REQUEST,
    code: ERROR_CODES.UNSUPPORTED_FILE_FORMAT,
  });
}

export async function validateUploadedDatasetFile(
  filePath: string,
  originalFilename: string,
  maxBytes: number,
): Promise<{ sanitizedFilename: string; format: DatasetFormat; byteSize: number }> {
  const sanitizedFilename = sanitizeOriginalFilename(originalFilename);
  const format = detectExtensionFormat(sanitizedFilename);

  const stats = await fsPromises.stat(filePath);
  if (stats.size === 0) {
    throw new AppError('Uploaded file is empty (0 bytes)', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  if (stats.size > maxBytes) {
    throw new AppError(`File exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))}MB`, {
      statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE,
      code: ERROR_CODES.PAYLOAD_TOO_LARGE,
    });
  }

  const handle = await fsPromises.open(filePath, 'r');
  try {
    const sampleSize = Math.min(stats.size, 8192);
    const buffer = Buffer.alloc(sampleSize);
    await handle.read(buffer, 0, sampleSize, 0);

    if (format === 'xlsx') {
      const isZip =
        buffer.subarray(0, 4).equals(ZIP_MAGIC_PREFIX) ||
        buffer.subarray(0, 4).equals(ZIP_EMPTY_MAGIC);
      if (!isZip) {
        throw new AppError('Invalid .xlsx file signature (file content is not a valid OOXML workbook)', {
          statusCode: HTTP_STATUS.BAD_REQUEST,
          code: ERROR_CODES.UNSUPPORTED_FILE_FORMAT,
        });
      }
    } else if (format === 'csv') {
      if (
        buffer.subarray(0, 4).equals(ZIP_MAGIC_PREFIX) ||
        buffer.subarray(0, 8).equals(OLE2_XLS_MAGIC) ||
        buffer.includes(0x00)
      ) {
        throw new AppError('File content appears to be binary rather than valid UTF-8 CSV text', {
          statusCode: HTTP_STATUS.BAD_REQUEST,
          code: ERROR_CODES.UNSUPPORTED_FILE_FORMAT,
        });
      }

      const decoder = new TextDecoder('utf-8', { fatal: true });
      try {
        // Trim up to 3 trailing bytes in case a multi-byte UTF-8 character spans the 8KB boundary
        const checkSlice = sampleSize === 8192 ? buffer.subarray(0, sampleSize - 3) : buffer;
        decoder.decode(checkSlice);
      } catch {
        throw new AppError('CSV file contains invalid UTF-8 byte sequences', {
          statusCode: HTTP_STATUS.BAD_REQUEST,
          code: ERROR_CODES.BAD_REQUEST,
        });
      }
    }
  } finally {
    await handle.close();
  }

  return {
    sanitizedFilename,
    format,
    byteSize: stats.size,
  };
}
