import { env } from '../config/env';
import { analyzeCsvStream, type AnalyzedDatasetResult } from '../services/dataProcessing/csvParser.service';
import { analyzeExcelStream } from '../services/dataProcessing/excelParser.service';
import { getStorageAdapter } from '../storage';
import type { DatasetFormat } from '../types/dataset.types';

export interface ProcessDatasetPayload {
  storageKey: string;
  format: DatasetFormat;
}

export async function runDatasetIngestionAnalysis(
  payload: ProcessDatasetPayload,
): Promise<AnalyzedDatasetResult> {
  const storage = getStorageAdapter();
  const stream = storage.openReadStream(payload.storageKey);

  const limits = {
    maxRows: env.MAX_DATASET_ROWS,
    maxColumns: env.MAX_DATASET_COLUMNS,
    previewRows: 25,
  };

  if (payload.format === 'csv') {
    return analyzeCsvStream(stream, limits);
  }

  return analyzeExcelStream(stream, limits);
}
