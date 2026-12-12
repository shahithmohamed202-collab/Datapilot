import type { DataRow } from './csvParser.service';
import { isEmptyCell } from './typeInference.service';

export type TransformationStepType =
  | 'trim_whitespace'
  | 'normalize_nulls'
  | 'deduplicate_rows'
  | 'snake_case_headers'
  | 'fill_missing'
  | 'standardize_categories'
  | 'handle_outliers'
  | 'drop_empty_columns';

export interface TransformationStep {
  type: TransformationStepType;
  nullTokens?: string[];
  dedupeByColumns?: string[];
  column?: string;
  strategy?: 'mean' | 'median' | 'mode' | 'constant';
  value?: string | number | boolean;
  action?: 'clip' | 'remove';
}

export interface TransformationAudit {
  stepsApplied: TransformationStepType[];
  rowsBefore: number;
  rowsAfter: number;
  duplicatesRemoved: number;
  cellsModified: number;
}

export interface TransformationResult {
  headers: string[];
  rows: DataRow[];
  audit: TransformationAudit;
}

const DEFAULT_NULL_TOKENS = new Set(['', 'null', 'none', 'n/a', 'na', 'nan', 'undefined', '-']);

function toSnakeCase(input: string): string {
  return input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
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

export function applyTransformations(
  initialHeaders: string[],
  initialRows: DataRow[],
  steps: TransformationStep[],
): TransformationResult {
  let headers = [...initialHeaders];
  let rows = initialRows.map((row) => ({ ...row }));

  const rowsBefore = rows.length;
  let duplicatesRemoved = 0;
  let cellsModified = 0;
  const stepsApplied: TransformationStepType[] = [];

  for (const step of steps) {
    stepsApplied.push(step.type);

    if (step.type === 'trim_whitespace') {
      rows = rows.map((row) => {
        const nextRow: DataRow = {};
        for (const key of Object.keys(row)) {
          const val = row[key];
          if (typeof val === 'string') {
            const trimmed = val.trim();
            if (trimmed !== val) cellsModified += 1;
            nextRow[key] = trimmed;
          } else {
            nextRow[key] = val;
          }
        }
        return nextRow;
      });
    } else if (step.type === 'normalize_nulls') {
      const tokens = step.nullTokens
        ? new Set(step.nullTokens.map((t) => t.trim().toLowerCase()))
        : DEFAULT_NULL_TOKENS;

      rows = rows.map((row) => {
        const nextRow: DataRow = {};
        for (const key of Object.keys(row)) {
          const val = row[key];
          if (typeof val === 'string' && tokens.has(val.trim().toLowerCase())) {
            cellsModified += 1;
            nextRow[key] = null;
          } else {
            nextRow[key] = val === undefined ? null : val;
          }
        }
        return nextRow;
      });
    } else if (step.type === 'deduplicate_rows') {
      const seen = new Set<string>();
      const targetKeys =
        step.dedupeByColumns && step.dedupeByColumns.length > 0 ? step.dedupeByColumns : headers;

      const uniqueRows: DataRow[] = [];
      for (const row of rows) {
        const signature = JSON.stringify(targetKeys.map((k) => row[k] ?? null));
        if (seen.has(signature)) {
          duplicatesRemoved += 1;
        } else {
          seen.add(signature);
          uniqueRows.push(row);
        }
      }
      rows = uniqueRows;
    } else if (step.type === 'snake_case_headers') {
      const headerMap = new Map<string, string>();
      headers = headers.map((h) => {
        const next = toSnakeCase(h) || h;
        headerMap.set(h, next);
        return next;
      });

      rows = rows.map((row) => {
        const nextRow: DataRow = {};
        for (const [oldKey, value] of Object.entries(row)) {
          const mappedKey = headerMap.get(oldKey) ?? toSnakeCase(oldKey);
          nextRow[mappedKey] = value;
        }
        return nextRow;
      });
    } else if (step.type === 'fill_missing' && step.column && headers.includes(step.column)) {
      const col = step.column;
      const strategy = step.strategy ?? 'mode';
      let fillValue: unknown = step.value ?? '';

      if (strategy === 'mean' || strategy === 'median') {
        const nums = rows.map((r) => toNumeric(r[col])).filter((n): n is number => n !== null).sort((a, b) => a - b);
        if (nums.length > 0) {
          if (strategy === 'mean') {
            fillValue = Math.round((nums.reduce((s, n) => s + n, 0) / nums.length) * 100) / 100;
          } else {
            const mid = Math.floor(nums.length / 2);
            fillValue = nums.length % 2 === 0 ? (nums[mid - 1]! + nums[mid]!) / 2 : nums[mid]!;
          }
        }
      } else if (strategy === 'mode') {
        const counts = new Map<string, { raw: unknown; count: number }>();
        for (const r of rows) {
          const val = r[col];
          if (isEmptyCell(val)) continue;
          const k = String(val);
          const entry = counts.get(k);
          if (entry) entry.count += 1;
          else counts.set(k, { raw: val, count: 1 });
        }
        const best = [...counts.values()].sort((a, b) => b.count - a.count)[0];
        if (best) fillValue = best.raw;
      }

      rows = rows.map((row) => {
        if (!isEmptyCell(row[col])) return row;
        cellsModified += 1;
        return { ...row, [col]: fillValue };
      });
    } else if (step.type === 'standardize_categories' && step.column && headers.includes(step.column)) {
      const col = step.column;
      const groups = new Map<string, Map<string, number>>();
      for (const row of rows) {
        const val = row[col];
        if (isEmptyCell(val)) continue;
        const norm = String(val).trim().toLowerCase().replace(/[\s_-]+/g, ' ');
        const map = groups.get(norm) ?? new Map<string, number>();
        map.set(String(val), (map.get(String(val)) ?? 0) + 1);
        groups.set(norm, map);
      }
      const canonicalMap = new Map<string, string>();
      for (const map of groups.values()) {
        if (map.size < 2) continue;
        const best = [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0].trim();
        for (const raw of map.keys()) {
          if (raw !== best) canonicalMap.set(raw, best);
        }
      }
      rows = rows.map((row) => {
        const val = row[col];
        if (val === null || val === undefined) return row;
        const replacement = canonicalMap.get(String(val));
        if (!replacement) return row;
        cellsModified += 1;
        return { ...row, [col]: replacement };
      });
    } else if (step.type === 'handle_outliers' && step.column && headers.includes(step.column)) {
      const col = step.column;
      const nums = rows.map((r) => toNumeric(r[col])).filter((n): n is number => n !== null).sort((a, b) => a - b);
      if (nums.length >= 4) {
        const q1 = nums[Math.floor(nums.length * 0.25)]!;
        const q3 = nums[Math.floor(nums.length * 0.75)]!;
        const iqr = q3 - q1;
        const lower = q1 - 1.5 * iqr;
        const upper = q3 + 1.5 * iqr;
        if (step.action === 'remove') {
          rows = rows.filter((r) => {
            const n = toNumeric(r[col]);
            return n === null || (n >= lower && n <= upper);
          });
        } else {
          rows = rows.map((row) => {
            const n = toNumeric(row[col]);
            if (n === null || (n >= lower && n <= upper)) return row;
            cellsModified += 1;
            return { ...row, [col]: n < lower ? lower : upper };
          });
        }
      }
    } else if (step.type === 'drop_empty_columns') {
      const nonEmptyCols = headers.filter((col) => rows.some((r) => !isEmptyCell(r[col])));
      if (nonEmptyCols.length > 0 && nonEmptyCols.length < headers.length) {
        headers = nonEmptyCols;
        rows = rows.map((r) => {
          const next: DataRow = {};
          for (const col of headers) next[col] = r[col] ?? null;
          return next;
        });
      }
    }
  }

  return {
    headers,
    rows,
    audit: {
      stepsApplied,
      rowsBefore,
      rowsAfter: rows.length,
      duplicatesRemoved,
      cellsModified,
    },
  };
}
