import { describe, expect, it } from 'vitest';
import { parseCsvContent, serializeToCsv } from '../src/services/dataProcessing/csvParser.service';
import {
  parseExcelBuffer,
  serializeToExcelBuffer,
} from '../src/services/dataProcessing/excelParser.service';
import { applyTransformations } from '../src/services/dataProcessing/transformation.service';

describe('Data Processing Services', () => {
  it('parses CSV content and preserves headers & rows', () => {
    const csv = 'Full Name,Email Address,Status\n  Alice  ,alice@example.com,N/A\nBob,bob@example.com,active';
    const parsed = parseCsvContent(csv);

    expect(parsed.headers).toEqual(['Full Name', 'Email Address', 'Status']);
    expect(parsed.rowCount).toBe(2);
    expect(parsed.rows[0]?.['Full Name']).toBe('  Alice  ');
  });

  it('applies reproducible cleaning transformations with audit metrics', () => {
    const headers = ['Full Name', 'Status'];
    const rows = [
      { 'Full Name': '  Alice  ', Status: 'N/A' },
      { 'Full Name': 'Alice', Status: '' },
      { 'Full Name': 'Bob', Status: 'active' },
    ];

    const result = applyTransformations(headers, rows, [
      { type: 'trim_whitespace' },
      { type: 'normalize_nulls' },
      { type: 'deduplicate_rows' },
      { type: 'snake_case_headers' },
    ]);

    expect(result.headers).toEqual(['full_name', 'status']);
    expect(result.rows).toEqual([
      { full_name: 'Alice', status: null },
      { full_name: 'Bob', status: 'active' },
    ]);
    expect(result.audit.rowsBefore).toBe(3);
    expect(result.audit.rowsAfter).toBe(2);
    expect(result.audit.duplicatesRemoved).toBe(1);
    expect(result.audit.cellsModified).toBe(3);

    const exportedCsv = serializeToCsv(result.rows, result.headers);
    expect(exportedCsv).toContain('full_name,status');
  });

  it('round-trips rows through ExcelJS buffer serialization and parsing', async () => {
    const headers = ['id', 'customer_name'];
    const rows = [
      { id: 1, customer_name: 'Acme Corp' },
      { id: 2, customer_name: 'Globex' },
    ];

    const buffer = await serializeToExcelBuffer(rows, headers, 'Customers');
    const parsed = await parseExcelBuffer(buffer, 'Customers');

    expect(parsed.sheetName).toBe('Customers');
    expect(parsed.headers).toEqual(['id', 'customer_name']);
    expect(parsed.rowCount).toBe(2);
    expect(parsed.rows[0]).toEqual({ id: 1, customer_name: 'Acme Corp' });
  });
});
