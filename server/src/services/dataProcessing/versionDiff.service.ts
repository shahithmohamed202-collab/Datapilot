import type { DataRow } from './csvParser.service';

export interface DatasetVersionDiff {
  columnsAdded: string[];
  columnsRemoved: string[];
  rowsBefore: number;
  rowsAfter: number;
  rowsAdded: number;
  rowsRemoved: number;
  cellsModified: number;
}

export function compareDatasetTables(
  headersA: string[],
  rowsA: DataRow[],
  headersB: string[],
  rowsB: DataRow[],
): DatasetVersionDiff {
  const columnsAdded = headersB.filter((h) => !headersA.includes(h));
  const columnsRemoved = headersA.filter((h) => !headersB.includes(h));
  const shared = headersA.filter((h) => headersB.includes(h));

  const sig = (row: DataRow) => JSON.stringify(shared.map((h) => row[h] ?? null));
  const countsA = new Map<string, number>();
  const countsB = new Map<string, number>();
  for (const r of rowsA) countsA.set(sig(r), (countsA.get(sig(r)) ?? 0) + 1);
  for (const r of rowsB) countsB.set(sig(r), (countsB.get(sig(r)) ?? 0) + 1);

  let rowsRemoved = 0;
  let rowsAdded = 0;
  for (const [k, n] of countsA) rowsRemoved += Math.max(0, n - (countsB.get(k) ?? 0));
  for (const [k, n] of countsB) rowsAdded += Math.max(0, n - (countsA.get(k) ?? 0));

  let cellsModified = 0;
  const minLen = Math.min(rowsA.length, rowsB.length);
  for (let i = 0; i < minLen; i += 1) {
    for (const col of shared) {
      if ((rowsA[i]?.[col] ?? null) !== (rowsB[i]?.[col] ?? null)) {
        cellsModified += 1;
      }
    }
  }

  return {
    columnsAdded,
    columnsRemoved,
    rowsBefore: rowsA.length,
    rowsAfter: rowsB.length,
    rowsAdded,
    rowsRemoved,
    cellsModified,
  };
}
