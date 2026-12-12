import type { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { ERROR_CODES } from '../../constants/errorCodes';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { AppError } from '../../utils/appError';
import type { AnalyzedDatasetResult, DataRow, ParsedDatasetResult } from './csvParser.service';
import { normalizeHeaders } from './headerNormalizer.service';
import {
  createAnalysisAccumulator,
  finalizeAnalysisAccumulator,
  recordRowInAccumulator,
  type StreamingAnalysisAccumulator,
} from './previewGenerator.service';

export interface ParsedExcelResult extends ParsedDatasetResult {
  sheetName: string;
  availableSheets: string[];
}

function normalizeCellValue(value: ExcelJS.CellValue): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text;
    if ('result' in value) return value.result ?? null;
    if (value instanceof Date) return value.toISOString();
  }
  return value;
}

export async function parseExcelBuffer(
  buffer: Buffer | ArrayBuffer,
  requestedSheet?: string,
): Promise<ParsedExcelResult> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as ArrayBuffer);

  const availableSheets = workbook.worksheets.map((ws) => ws.name);
  if (availableSheets.length === 0) {
    throw new AppError('Excel workbook contains no worksheets', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  const worksheet = requestedSheet
    ? workbook.getWorksheet(requestedSheet)
    : workbook.worksheets[0];

  if (!worksheet) {
    throw new AppError(`Worksheet "${requestedSheet}" was not found`, {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  const headerRow = worksheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const label = String(normalizeCellValue(cell.value) ?? '').trim();
    if (label) {
      headers[colNumber - 1] = label;
    }
  });

  const cleanHeaders = headers.filter((h): h is string => Boolean(h));
  if (cleanHeaders.length === 0) {
    throw new AppError('Worksheet header row is empty', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  const rows: DataRow[] = [];
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: DataRow = {};
    let hasValue = false;

    headers.forEach((header, idx) => {
      if (!header) return;
      const cellValue = normalizeCellValue(row.getCell(idx + 1).value);
      if (cellValue !== null && cellValue !== '') {
        hasValue = true;
      }
      record[header] = cellValue;
    });

    if (hasValue) {
      rows.push(record);
    }
  });

  return {
    sheetName: worksheet.name,
    availableSheets,
    headers: cleanHeaders,
    rows,
    rowCount: rows.length,
    warnings: [],
  };
}

export async function serializeToExcelBuffer(
  rows: DataRow[],
  headers: string[],
  sheetName = 'CleanedData',
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName);

  worksheet.columns = headers.map((header) => ({
    header,
    key: header,
  }));

  for (const row of rows) {
    worksheet.addRow(row);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function analyzeExcelStream(
  stream: Readable,
  limits: { maxRows: number; maxColumns: number; previewRows?: number },
): Promise<AnalyzedDatasetResult> {
  const workbookReader = new ExcelJS.stream.xlsx.WorkbookReader(stream, {
    sharedStrings: 'cache',
    worksheets: 'emit',
  });

  let accumulator: StreamingAnalysisAccumulator | null = null;
  let processedFirstSheet = false;

  try {
    for await (const worksheetReader of workbookReader) {
      if (processedFirstSheet) break;
      processedFirstSheet = true;

      for await (const row of worksheetReader) {
        const rawValues = Array.isArray(row.values) ? row.values.slice(1) : [];
        const ordered = rawValues.map((cell) => normalizeCellValue(cell as ExcelJS.CellValue));
        const hasNonEmpty = ordered.some((v) => v !== null && String(v).trim() !== '');

        if (!hasNonEmpty) continue;

        if (!accumulator) {
          if (ordered.length > limits.maxColumns) {
            throw new AppError(
              `Excel column count (${ordered.length}) exceeds maximum limit of ${limits.maxColumns}`,
              {
                statusCode: HTTP_STATUS.BAD_REQUEST,
                code: ERROR_CODES.VALIDATION_ERROR,
              },
            );
          }
          const normalized = normalizeHeaders(ordered.map((v) => String(v ?? '')));
          accumulator = createAnalysisAccumulator(normalized);
          continue;
        }

        if (accumulator.rowCount >= limits.maxRows) {
          throw new AppError(`Dataset exceeds maximum row limit of ${limits.maxRows}`, {
            statusCode: HTTP_STATUS.BAD_REQUEST,
            code: ERROR_CODES.VALIDATION_ERROR,
          });
        }

        recordRowInAccumulator(accumulator, ordered, limits.previewRows);
      }
    }
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      `Malformed Excel workbook: ${error instanceof Error ? error.message : 'Unable to parse .xlsx'}`,
      {
        statusCode: HTTP_STATUS.BAD_REQUEST,
        code: ERROR_CODES.BAD_REQUEST,
      },
    );
  } finally {
    stream.destroy();
  }

  if (!processedFirstSheet || !accumulator) {
    throw new AppError('Excel workbook contains no readable worksheet headers', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  if (accumulator.rowCount === 0) {
    throw new AppError('Excel worksheet contains headers but no data rows', {
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: ERROR_CODES.BAD_REQUEST,
    });
  }

  return finalizeAnalysisAccumulator(accumulator);
}
