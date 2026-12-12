import type { InferredColumnType } from '../../types/dataset.types';

const NULL_TOKENS = new Set(['', 'null', 'none', 'n/a', 'na', 'nan', 'undefined']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INTEGER_REGEX = /^-?\d+$/;
const NUMBER_REGEX = /^-?\d+(?:\.\d+)?$/;
const BOOLEAN_TOKENS = new Set(['true', 'false', 'yes', 'no']);
const DATE_LIKE_REGEX =
  /^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?$|^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/;

export function isEmptyCell(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') {
    return NULL_TOKENS.has(value.trim().toLowerCase());
  }
  return false;
}

export function classifyCellValue(value: unknown): Exclude<InferredColumnType, 'empty'> {
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? 'integer' : 'number';
  }
  if (value instanceof Date) return 'date';

  const text = String(value).trim();
  const lower = text.toLowerCase();

  if (BOOLEAN_TOKENS.has(lower)) return 'boolean';
  if (INTEGER_REGEX.test(text)) return 'integer';
  if (NUMBER_REGEX.test(text)) return 'number';
  if (EMAIL_REGEX.test(text)) return 'email';
  if (DATE_LIKE_REGEX.test(text) && !Number.isNaN(Date.parse(text))) return 'date';

  return 'string';
}

export function mergeInferredTypes(
  observedTypes: Set<Exclude<InferredColumnType, 'empty'>>,
): InferredColumnType {
  if (observedTypes.size === 0) return 'empty';
  if (observedTypes.size === 1) {
    return Array.from(observedTypes)[0] ?? 'string';
  }
  if (observedTypes.size === 2 && observedTypes.has('integer') && observedTypes.has('number')) {
    return 'number';
  }
  return 'string';
}
