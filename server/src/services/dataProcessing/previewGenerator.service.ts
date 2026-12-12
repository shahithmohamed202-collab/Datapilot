import type { DatasetColumnMetadata, InferredColumnType } from '../../types/dataset.types';
import type { NormalizedHeader } from './headerNormalizer.service';
import { classifyCellValue, isEmptyCell, mergeInferredTypes } from './typeInference.service';

export const DEFAULT_PREVIEW_ROW_LIMIT = 25;
export const DEFAULT_SAMPLE_VALUE_LIMIT = 3;

export interface StreamingAnalysisAccumulator {
  headers: NormalizedHeader[];
  rowCount: number;
  previewRows: Array<Record<string, unknown>>;
  nullCounts: number[];
  observedTypes: Array<Set<Exclude<InferredColumnType, 'empty'>>>;
  sampleValues: string[][];
}

export function createAnalysisAccumulator(headers: NormalizedHeader[]): StreamingAnalysisAccumulator {
  return {
    headers,
    rowCount: 0,
    previewRows: [],
    nullCounts: headers.map(() => 0),
    observedTypes: headers.map(() => new Set()),
    sampleValues: headers.map(() => []),
  };
}

export function recordRowInAccumulator(
  acc: StreamingAnalysisAccumulator,
  orderedValues: unknown[],
  previewLimit = DEFAULT_PREVIEW_ROW_LIMIT,
): void {
  acc.rowCount += 1;
  const previewRecord: Record<string, unknown> = {};
  const capturePreview = acc.previewRows.length < previewLimit;

  acc.headers.forEach((header, idx) => {
    const rawValue = idx < orderedValues.length ? orderedValues[idx] : null;
    const normalizedValue = rawValue === undefined ? null : rawValue;

    if (capturePreview) {
      previewRecord[header.name] = normalizedValue;
    }

    if (isEmptyCell(normalizedValue)) {
      acc.nullCounts[idx] = (acc.nullCounts[idx] ?? 0) + 1;
      return;
    }

    const cellType = classifyCellValue(normalizedValue);
    acc.observedTypes[idx]?.add(cellType);

    const samples = acc.sampleValues[idx];
    if (samples && samples.length < DEFAULT_SAMPLE_VALUE_LIMIT) {
      const asStr = String(normalizedValue).trim();
      if (asStr && !samples.includes(asStr)) {
        samples.push(asStr.slice(0, 80));
      }
    }
  });

  if (capturePreview) {
    acc.previewRows.push(previewRecord);
  }
}

export function finalizeAnalysisAccumulator(acc: StreamingAnalysisAccumulator): {
  rowCount: number;
  columnCount: number;
  columns: DatasetColumnMetadata[];
  previewRows: Array<Record<string, unknown>>;
} {
  const columns: DatasetColumnMetadata[] = acc.headers.map((header, idx) => ({
    name: header.name,
    normalizedName: header.normalizedName,
    inferredType: mergeInferredTypes(acc.observedTypes[idx] ?? new Set()),
    nullCount: acc.nullCounts[idx] ?? 0,
    sampleValues: acc.sampleValues[idx] ?? [],
  }));

  return {
    rowCount: acc.rowCount,
    columnCount: acc.headers.length,
    columns,
    previewRows: acc.previewRows,
  };
}
