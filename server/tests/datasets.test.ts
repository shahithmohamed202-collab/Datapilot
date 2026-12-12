import fsPromises from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/testDb';

async function buildSampleXlsxBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Orders');
  sheet.addRow(['Order ID', 'Customer Email', 'Amount', 'Verified']);
  sheet.addRow([101, 'alice@acme.com', 249.5, true]);
  sheet.addRow([102, 'bob@globex.io', 99.0, false]);
  const arr = await workbook.xlsx.writeBuffer();
  return Buffer.from(arr);
}

describe('Dataset Management, Streaming Ingestion & Storage Security', () => {
  const app = createApp();

  beforeAll(async () => {
    await startTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  async function registerAndLoginAgent(email: string) {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: email.split('@')[0] ?? 'User',
      email,
      password: 'Password123',
    });
    return agent;
  }

  it('rejects unauthenticated dataset requests', async () => {
    const res = await request(app).get('/api/v1/datasets');
    expect(res.status).toBe(401);
  });

  it('uploads CSV and XLSX datasets, infers column types, generates previews, and hides storageKey', async () => {
    const agent = await registerAndLoginAgent('owner@datapilot.dev');

    const csvContent = [
      'Customer ID,Email,Total Spend,Signup Date,Active',
      '1,ada@example.com,120.50,2026-01-15,true',
      '2,grace@example.com,85,2026-02-20,false',
      '3,,200.25,2026-03-01,true',
    ].join('\n');

    const csvRes = await agent
      .post('/api/v1/datasets')
      .field('displayName', 'Customers Q1')
      .attach('file', Buffer.from(csvContent, 'utf8'), 'customers.csv');

    expect(csvRes.status).toBe(201);
    expect(csvRes.body.data.dataset).toMatchObject({
      displayName: 'Customers Q1',
      originalFilename: 'customers.csv',
      fileFormat: 'csv',
      rowCount: 3,
      columnCount: 5,
      processingStatus: 'ready',
      qualityScore: null,
    });
    expect(csvRes.body.data.dataset.storageKey).toBeUndefined();
    expect(csvRes.body.data.dataset.previewRows).toHaveLength(3);

    const cols = csvRes.body.data.dataset.columns as Array<{
      name: string;
      normalizedName: string;
      inferredType: string;
      nullCount: number;
    }>;
    expect(cols.find((c) => c.normalizedName === 'customer_id')?.inferredType).toBe('integer');
    expect(cols.find((c) => c.normalizedName === 'email')).toMatchObject({
      inferredType: 'email',
      nullCount: 1,
    });
    expect(cols.find((c) => c.normalizedName === 'total_spend')?.inferredType).toBe('number');
    expect(cols.find((c) => c.normalizedName === 'signup_date')?.inferredType).toBe('date');
    expect(cols.find((c) => c.normalizedName === 'active')?.inferredType).toBe('boolean');

    const xlsxBuffer = await buildSampleXlsxBuffer();
    const xlsxRes = await agent
      .post('/api/v1/datasets')
      .attach('file', xlsxBuffer, 'orders.xlsx');

    expect(xlsxRes.status).toBe(201);
    expect(xlsxRes.body.data.dataset).toMatchObject({
      originalFilename: 'orders.xlsx',
      fileFormat: 'xlsx',
      rowCount: 2,
      columnCount: 4,
      processingStatus: 'ready',
      qualityScore: null,
    });
  });

  it('handles duplicate filenames cleanly without overwriting files on disk', async () => {
    const agent = await registerAndLoginAgent('dupfiles@datapilot.dev');
    const csvA = Buffer.from('id,name\n1,Alpha\n', 'utf8');
    const csvB = Buffer.from('id,name\n1,Beta\n2,Gamma\n', 'utf8');

    const first = await agent.post('/api/v1/datasets').attach('file', csvA, 'sales.csv');
    const second = await agent.post('/api/v1/datasets').attach('file', csvB, 'sales.csv');

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body.data.dataset.id).not.toBe(second.body.data.dataset.id);
    expect(first.body.data.dataset.rowCount).toBe(1);
    expect(second.body.data.dataset.rowCount).toBe(2);

    const delFirst = await agent.delete(`/api/v1/datasets/${first.body.data.dataset.id}`);
    expect(delFirst.status).toBe(200);

    const getSecond = await agent.get(`/api/v1/datasets/${second.body.data.dataset.id}`);
    expect(getSecond.status).toBe(200);
    expect(getSecond.body.data.dataset.rowCount).toBe(2);
  });

  it('rejects malformed, empty, .xls, binary-disguised, and oversized files and cleans up temp files', async () => {
    const agent = await registerAndLoginAgent('validation@datapilot.dev');

    // Empty file
    const emptyRes = await agent
      .post('/api/v1/datasets')
      .attach('file', Buffer.alloc(0), 'empty.csv');
    expect(emptyRes.status).toBe(400);

    // Unsupported .xls
    const xlsRes = await agent
      .post('/api/v1/datasets')
      .attach('file', Buffer.from('dummy'), 'legacy.xls');
    expect(xlsRes.status).toBe(400);
    expect(xlsRes.body.error.code).toBe('UNSUPPORTED_FILE_FORMAT');

    // Fake .xlsx with non-ZIP content
    const fakeXlsx = await agent
      .post('/api/v1/datasets')
      .attach('file', Buffer.from('not-a-zip-workbook'), 'fake.xlsx');
    expect(fakeXlsx.status).toBe(400);
    expect(fakeXlsx.body.error.code).toBe('UNSUPPORTED_FILE_FORMAT');

    // Binary NUL byte disguised as .csv
    const binaryCsv = await agent
      .post('/api/v1/datasets')
      .attach('file', Buffer.from([0x4d, 0x5a, 0x00, 0x00, 0x2c]), 'malware.csv');
    expect(binaryCsv.status).toBe(400);

    // Oversized file (> 1MB configured in tests/setup.ts)
    const bigBuffer = Buffer.alloc(1024 * 1024 + 512, 'a');
    const oversized = await agent
      .post('/api/v1/datasets')
      .attach('file', bigBuffer, 'huge.csv');
    expect(oversized.status).toBe(413);
    expect(oversized.body.error.code).toBe('PAYLOAD_TOO_LARGE');

    // Row limit exceeded (> 500 rows in tests/setup.ts)
    const lines = ['id,val'];
    for (let i = 0; i < 505; i += 1) {
      lines.push(`${i},ok`);
    }
    const tooManyRows = await agent
      .post('/api/v1/datasets')
      .attach('file', Buffer.from(lines.join('\n'), 'utf8'), 'many_rows.csv');
    expect(tooManyRows.status).toBe(400);

    // Verify temp directory cleanup
    const tmpDir = path.resolve(process.env.STORAGE_LOCAL_DIR!, 'tmp');
    const remainingTmp = await fsPromises.readdir(tmpDir).catch(() => []);
    expect(remainingTmp).toEqual([]);
  });

  it('enforces per-user dataset ownership and supports search, filter, rename, and delete', async () => {
    const userA = await registerAndLoginAgent('usera@datapilot.dev');
    const userB = await registerAndLoginAgent('userb@datapilot.dev');

    const upload = await userA
      .post('/api/v1/datasets')
      .field('displayName', 'Revenue 2026')
      .attach('file', Buffer.from('month,rev\nJan,100\n', 'utf8'), 'rev.csv');
    const datasetId = upload.body.data.dataset.id as string;

    // Cross-user access blocked
    const crossGet = await userB.get(`/api/v1/datasets/${datasetId}`);
    expect(crossGet.status).toBe(403);

    const crossPatch = await userB
      .patch(`/api/v1/datasets/${datasetId}`)
      .send({ displayName: 'Hijacked' });
    expect(crossPatch.status).toBe(403);

    const crossDelete = await userB.delete(`/api/v1/datasets/${datasetId}`);
    expect(crossDelete.status).toBe(403);

    // Search & filter
    const searchHit = await userA.get('/api/v1/datasets?search=Revenue&format=csv');
    expect(searchHit.status).toBe(200);
    expect(searchHit.body.data.datasets).toHaveLength(1);

    const searchMiss = await userA.get('/api/v1/datasets?format=xlsx');
    expect(searchMiss.status).toBe(200);
    expect(searchMiss.body.data.datasets).toHaveLength(0);

    // Rename
    const rename = await userA
      .patch(`/api/v1/datasets/${datasetId}`)
      .send({ displayName: 'Revenue FY26' });
    expect(rename.status).toBe(200);
    expect(rename.body.data.dataset.displayName).toBe('Revenue FY26');

    // Delete & verify gone
    const del = await userA.delete(`/api/v1/datasets/${datasetId}`);
    expect(del.status).toBe(200);

    const getDeleted = await userA.get(`/api/v1/datasets/${datasetId}`);
    expect(getDeleted.status).toBe(404);
  });
});
