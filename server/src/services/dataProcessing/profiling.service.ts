import type { ColumnProfileStats, QualityIssue, QualityScoreBreakdown } from '../../models/DataProfile.model';
import type { DataRow } from './csvParser.service';
import { classifyCellValue, isEmptyCell, mergeInferredTypes } from './typeInference.service';

export interface DatasetProfileOutput {
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  score: QualityScoreBreakdown;
  columns: ColumnProfileStats[];
  issues: QualityIssue[];
}

function round(val: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

function severityFor(ratio: number): 'low' | 'medium' | 'high' {
  if (ratio >= 0.2) return 'high';
  if (ratio >= 0.05) return 'medium';
  return 'low';
}

function toNumeric(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(/,/g, '');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function profileDatasetTable(headers: string[], rows: DataRow[]): DatasetProfileOutput {
  const rowCount = rows.length;
  const columnCount = headers.length;
  const issues: QualityIssue[] = [];
  let issueSeq = 0;

  let missingCells = 0;
  let presentCells = 0;
  let inconsistentCells = 0;
  let invalidCells = 0;
  let typedChecked = 0;
  const columnProfiles: ColumnProfileStats[] = [];

  for (const col of headers) {
    const missingIdx: number[] = [];
    const whitespaceIdx: number[] = [];
    const counts = new Map<string, number>();
    const observedTypes = new Set<Exclude<ReturnType<typeof classifyCellValue>, 'empty'>>();
    const numericVals: number[] = [];
    const numericIdx: number[] = [];

    rows.forEach((row, idx) => {
      const val = row[col];
      if (isEmptyCell(val)) {
        missingIdx.push(idx);
        return;
      }
      if (typeof val === 'string' && val.length > 0 && (val !== val.trim() || /\s{2,}/.test(val))) {
        whitespaceIdx.push(idx);
      }
      const key = String(val);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      observedTypes.add(classifyCellValue(val));
      const num = toNumeric(val);
      if (num !== null) {
        numericVals.push(num);
        numericIdx.push(idx);
      }
    });

    const inferredType = mergeInferredTypes(observedTypes);
    const present = rowCount - missingIdx.length;
    missingCells += missingIdx.length;
    presentCells += present;

    let numericStats: ColumnProfileStats['numericStats'] = null;
    if ((inferredType === 'integer' || inferredType === 'number') && numericVals.length > 0) {
      const sorted = [...numericVals].sort((a, b) => a - b);
      const mean = numericVals.reduce((s, n) => s + n, 0) / numericVals.length;
      const mid = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
      numericStats = {
        min: sorted[0]!,
        max: sorted[sorted.length - 1]!,
        mean: round(mean, 2),
        median: round(median, 2),
      };

      if (sorted.length >= 4) {
        const q1 = sorted[Math.floor(sorted.length * 0.25)]!;
        const q3 = sorted[Math.floor(sorted.length * 0.75)]!;
        const iqr = q3 - q1;
        const lower = q1 - 1.5 * iqr;
        const upper = q3 + 1.5 * iqr;
        const outlierIdx = numericIdx.filter((_, j) => numericVals[j]! < lower || numericVals[j]! > upper);
        if (outlierIdx.length > 0) {
          issues.push({
            id: `iss_${++issueSeq}`,
            type: 'outliers',
            severity: severityFor(outlierIdx.length / Math.max(present, 1)),
            column: col,
            description: `Column "${col}" has ${outlierIdx.length} numeric outlier(s) outside 1.5x IQR`,
            affectedCount: outlierIdx.length,
            sampleRows: outlierIdx.slice(0, 10),
          });
        }
      }
    }

    if (inferredType !== 'string' && inferredType !== 'empty') {
      typedChecked += present;
      let bad = 0;
      rows.forEach((row) => {
        const val = row[col];
        if (isEmptyCell(val)) return;
        const ct = classifyCellValue(val);
        if (inferredType === 'number' && (ct === 'integer' || ct === 'number')) return;
        if (ct !== inferredType) bad += 1;
      });
      invalidCells += bad;
    }

    if (inferredType === 'string' && counts.size > 1 && counts.size <= 50 && counts.size < present) {
      const groups = new Map<string, Set<string>>();
      for (const raw of counts.keys()) {
        const norm = raw.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
        const set = groups.get(norm) ?? new Set<string>();
        set.add(raw);
        groups.set(norm, set);
      }
      const multi = [...groups.values()].filter((s) => s.size > 1);
      if (multi.length > 0) {
        const nonCanonical = new Set<string>();
        for (const s of multi) {
          const sorted = [...s].sort();
          sorted.slice(1).forEach((v) => nonCanonical.add(v));
        }
        const catIdx: number[] = [];
        rows.forEach((row, idx) => {
          if (!isEmptyCell(row[col]) && nonCanonical.has(String(row[col]))) catIdx.push(idx);
        });
        inconsistentCells += catIdx.length;
        issues.push({
          id: `iss_${++issueSeq}`,
          type: 'inconsistent_categories',
          severity: severityFor(catIdx.length / Math.max(present, 1)),
          column: col,
          description: `Column "${col}" has ${multi.length} category value(s) with inconsistent casing or spacing`,
          affectedCount: catIdx.length,
          sampleRows: catIdx.slice(0, 10),
        });
      }
    }

    if (missingIdx.length > 0 && present > 0) {
      issues.push({
        id: `iss_${++issueSeq}`,
        type: 'missing_values',
        severity: severityFor(missingIdx.length / Math.max(rowCount, 1)),
        column: col,
        description: `Column "${col}" is missing ${missingIdx.length} of ${rowCount} values (${round((missingIdx.length / Math.max(rowCount, 1)) * 100)}%)`,
        affectedCount: missingIdx.length,
        sampleRows: missingIdx.slice(0, 10),
      });
    }

    if (rowCount > 0 && present === 0) {
      issues.push({
        id: `iss_${++issueSeq}`,
        type: 'empty_column',
        severity: 'medium',
        column: col,
        description: `Column "${col}" contains no non-empty values`,
        affectedCount: rowCount,
        sampleRows: [],
      });
    }

    if (whitespaceIdx.length > 0) {
      inconsistentCells += whitespaceIdx.length;
      issues.push({
        id: `iss_${++issueSeq}`,
        type: 'whitespace',
        severity: 'low',
        column: col,
        description: `Column "${col}" has ${whitespaceIdx.length} value(s) with leading, trailing, or repeated spaces`,
        affectedCount: whitespaceIdx.length,
        sampleRows: whitespaceIdx.slice(0, 10),
      });
    }

    const topValues = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([value, count]) => ({ value, count }));

    columnProfiles.push({
      name: col,
      inferredType,
      nullCount: missingIdx.length,
      nullPct: rowCount === 0 ? 0 : round((missingIdx.length / rowCount) * 100),
      uniqueCount: counts.size,
      whitespaceCount: whitespaceIdx.length,
      numericStats,
      topValues,
    });
  }

  const seenRows = new Set<string>();
  const duplicateIdx: number[] = [];
  rows.forEach((row, idx) => {
    const sig = JSON.stringify(headers.map((h) => row[h] ?? null));
    if (seenRows.has(sig)) duplicateIdx.push(idx);
    else seenRows.add(sig);
  });

  if (duplicateIdx.length > 0) {
    issues.push({
      id: `iss_${++issueSeq}`,
      type: 'duplicate_rows',
      severity: severityFor(duplicateIdx.length / Math.max(rowCount, 1)),
      column: null,
      description: `${duplicateIdx.length} exact duplicate row(s) detected`,
      affectedCount: duplicateIdx.length,
      sampleRows: duplicateIdx.slice(0, 10),
    });
  }

  const totalCells = rowCount * columnCount;
  const completeness = totalCells === 0 ? 100 : round((1 - missingCells / totalCells) * 100);
  const uniqueness = rowCount === 0 ? 100 : round((1 - duplicateIdx.length / rowCount) * 100);
  const validity = typedChecked === 0 ? 100 : round((1 - invalidCells / typedChecked) * 100);
  const consistency = presentCells === 0 ? 100 : round(Math.max(0, 1 - inconsistentCells / presentCells) * 100);
  const overall = round(completeness * 0.3 + uniqueness * 0.2 + validity * 0.3 + consistency * 0.2);

  return {
    rowCount,
    columnCount,
    duplicateRowCount: duplicateIdx.length,
    score: { overall, completeness, uniqueness, validity, consistency },
    columns: columnProfiles,
    issues,
  };
}
