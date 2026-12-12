import type { Readable } from 'node:stream';
import Papa from 'papaparse';
import { ERROR_CODES } from '../../constants/errorCodes';
import { HTTP_STATUS } from '../../constants/httpStatus';
import type { DatasetColumnMetadata } from '../../types/dataset.types';
import { AppError } from '../../utils/appError';
import { normalizeHeaders } from './headerNormalizer.service';
import {
  createAnalysisAccumulator,
  finalizeAnalysisAccumulator,
  recordRowInAccumulator,
  type StreamingAnalysisAccumulator,
} from './previewGenerator.service';

export type DataRow = Record<string, unknown>;

export interface ParsedDatasetResult {
  headers: string[];
  rows: DataRow[];
  rowCount: number;
  warnings: string[];
}

export interface AnalyzedDatasetResult {
  rowCount: number;
  columnCount: number;
  columns: DatasetColumnMetadata[];
  previewRows: DataRow[];
}

export function parseCsvContent(csvText: string): ParsedDatasetResult {
  const trimmed = csvText.trim();
  if (!trimmed) {
    throw new AppError('CSV content is empty', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  const result = Papa.parse<DataRow>(trimmed, {
    header: true,
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
    transformHeader: (header) => header.trim(),
  });

  const warnings = result.errors.map(
    (err) => `Row ${err.row ?? 'unknown'}: ${err.message} (${err.code})`,
  );

  const headers = (result.meta.fields ?? []).filter((h) => h.length > 0);
  if (headers.length === 0) {
    throw new AppError('CSV header row could not be detected', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  return {
    headers,
    rows: result.data,
    rowCount: result.data.length,
    warnings,
  };
}

export function serializeToCsv(rows: DataRow[], headers?: string[]): string {
  return Papa.unparse(rows, {
    columns: headers,
  });
}

export function analyzeCsvStream(
  stream: Readable,
  limits: { maxRows: number; maxColumns: number; previewRows?: number },
): Promise<AnalyzedDatasetResult> {
  return new Promise((resolve, reject) => {
    let accumulator: StreamingAnalysisAccumulator | null = null;
    let settled = false;

    const fail = (err: AppError) => {
      if (settled) return;
      settled = true;
      stream.destroy();
      reject(err);
    };

    stream.on('data', (chunk: Buffer | string) => {
      const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      if (text.includes('\uFFFD')) {
        fail(
          new AppError('CSV stream contains invalid UTF-8 characters', {
            statusCode: HTTP_STATUS.BAD_REQUEST,
            code: ERROR_CODES.BAD_REQUEST,
          }),
        );
      }
    });

    stream.on('error', (err) => {
      fail(
        new AppError(`Failed to read CSV stream: ${err.message}`, {
          statusCode: HTTP_STATUS.BAD_REQUEST,
          code: ERROR_CODES.BAD_REQUEST,
        }),
      );
    });

    Papa.parse<string[]>(stream, {
      header: false,
      skipEmptyLines: 'greedy',
      step: (results, parser) => {
        if (settled) {
          parser?.abort?.();
          return;
        }

        const fatalError = results.errors.find(
          (err) => err.type === 'Quotes' || err.type === 'Delimiter',
        );
        if (fatalError) {
          fail(
            new AppError(`Malformed CSV content: ${fatalError.message}`, {
              statusCode: HTTP_STATUS.BAD_REQUEST,
              code: ERROR_CODES.BAD_REQUEST,
            }),
          );
          parser?.abort?.();
          return;
        }

        const rowValues = results.data;
        if (!Array.isArray(rowValues)) return;

        if (!accumulator) {
          const nonEmptyHeaders = rowValues.filter((cell) => String(cell ?? '').trim().length > 0);
          if (nonEmptyHeaders.length === 0) {
            fail(
              new AppError('CSV header row is empty', {
                statusCode: HTTP_STATUS.BAD_REQUEST,
                code: ERROR_CODES.BAD_REQUEST,
              }),
            );
            parser?.abort?.();
            return;
          }

          if (rowValues.length > limits.maxColumns) {
            fail(
              new AppError(
                `CSV column count (${rowValues.length}) exceeds maximum limit of ${limits.maxColumns}`,
                {
                  statusCode: HTTP_STATUS.BAD_REQUEST,
                  code: ERROR_CODES.VALIDATION_ERROR,
                },
              ),
            );
            parser?.abort?.();
            return;
          }

          const normalized = normalizeHeaders(rowValues.map((v) => String(v ?? '')));
          accumulator = createAnalysisAccumulator(normalized);
          return;
        }

        if (rowValues.length > accumulator.headers.length + 2) {
          fail(
            new AppError(
              `Malformed CSV row ${accumulator.rowCount + 2}: expected ${accumulator.headers.length} columns but found ${rowValues.length}`,
              {
                statusCode: HTTP_STATUS.BAD_REQUEST,
                code: ERROR_CODES.BAD_REQUEST,
              },
            ),
          );
          parser?.abort?.();
          return;
        }

        if (accumulator.rowCount >= limits.maxRows) {
          fail(
            new AppError(`Dataset exceeds maximum row limit of ${limits.maxRows}`, {
              statusCode: HTTP_STATUS.BAD_REQUEST,
              code: ERROR_CODES.VALIDATION_ERROR,
            }),
          );
          parser?.abort?.();
          return;
        }

        recordRowInAccumulator(accumulator, rowValues, limits.previewRows);
      },
      complete: () => {
        if (settled) return;
        if (!accumulator) {
          fail(
            new AppError('CSV file contains no header or data rows', {
              statusCode: HTTP_STATUS.BAD_REQUEST,
              code: ERROR_CODES.BAD_REQUEST,
            }),
          );
          return;
        }
        if (accumulator.rowCount === 0) {
          fail(
            new AppError('CSV file contains headers but no data rows', {
              statusCode: HTTP_STATUS.BAD_REQUEST,
              code: ERROR_CODES.BAD_REQUEST,
            }),
          );
          return;
        }
        settled = true;
        resolve(finalizeAnalysisAccumulator(accumulator));
      },
      error: (err) => {
        fail(
          new AppError(`Failed to parse CSV: ${err.message}`, {
            statusCode: HTTP_STATUS.BAD_REQUEST,
            code: ERROR_CODES.BAD_REQUEST,
          }),
        );
      },
    });
  });
}
