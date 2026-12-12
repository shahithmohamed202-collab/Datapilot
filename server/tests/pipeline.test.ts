import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/testDb';

describe('Profiling, Cleaning, Versioning, Recommendations, Workflows & Reports API', () => {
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

  async function registerAndUpload() {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: 'Pipeline Tester',
      email: 'pipeline@datapilot.dev',
      password: 'Password123',
    });

    const csv = [
      'id,name,city,age',
      '1,  Alice  ,Chennai,29',
      '2,Bob,chennai,',
      '2,Bob,chennai,',
      '3,Charlie,Madurai,35',
    ].join('\n');

    const upload = await agent
      .post('/api/v1/datasets')
      .field('displayName', 'Customers Sample')
      .attach('file', Buffer.from(csv, 'utf8'), 'customers.csv');

    expect(upload.status).toBe(201);
    return { agent, datasetId: upload.body.data.dataset.id as string };
  }

  it('profiles a dataset, previews & applies cleaning, compares versions, rolls back, and exports', async () => {
    const { agent, datasetId } = await registerAndUpload();

    const prof = await agent.post(`/api/v1/datasets/${datasetId}/profile`);
    expect(prof.status).toBe(200);
    expect(prof.body.data.profile.duplicateRowCount).toBe(1);
    expect(prof.body.data.profile.issues.length).toBeGreaterThan(0);

    const steps = [
      { type: 'trim_whitespace' },
      { type: 'deduplicate_rows' },
      { type: 'fill_missing', column: 'age', strategy: 'median' },
    ];

    const preview = await agent.post(`/api/v1/datasets/${datasetId}/clean/preview`).send({ steps });
    expect(preview.status).toBe(200);
    expect(preview.body.data.audit.rowsBefore).toBe(4);
    expect(preview.body.data.audit.rowsAfter).toBe(3);
    expect(preview.body.data.audit.duplicatesRemoved).toBe(1);

    const applied = await agent.post(`/api/v1/datasets/${datasetId}/clean/apply`).send({ steps, note: 'Initial clean' });
    expect(applied.status).toBe(201);
    expect(applied.body.data.version).toBe(2);

    const versions = await agent.get(`/api/v1/datasets/${datasetId}/versions`);
    expect(versions.status).toBe(200);
    expect(versions.body.data.versions.length).toBe(2);

    const diff = await agent.get(`/api/v1/datasets/${datasetId}/compare?a=1&b=2`);
    expect(diff.status).toBe(200);
    expect(diff.body.data.diff.rowsBefore).toBe(4);
    expect(diff.body.data.diff.rowsAfter).toBe(3);

    const rollback = await agent.post(`/api/v1/datasets/${datasetId}/rollback`).send({ version: 1 });
    expect(rollback.status).toBe(201);
    expect(rollback.body.data.version).toBe(3);

    const csvDown = await agent.get(`/api/v1/datasets/${datasetId}/download?format=csv`);
    expect(csvDown.status).toBe(200);
    expect(csvDown.text).toContain('Alice');

    const pdf = await agent.get('/api/v1/reports/summary.pdf');
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toMatch(/application\/pdf/);
  });

  it('generates & approves recommendations and runs visual workflows', async () => {
    const { agent, datasetId } = await registerAndUpload();

    const gen = await agent.post('/api/v1/recommendations/generate').send({ datasetId });
    expect(gen.status).toBe(200);
    const recs = gen.body.data.recommendations as Array<{ _id: string }>;
    expect(recs.length).toBeGreaterThan(0);

    const approve = await agent.post(`/api/v1/recommendations/${recs[0]!._id}/approve`);
    expect(approve.status).toBe(201);
    expect(approve.body.data.recommendation.status).toBe('applied');

    const wfCreate = await agent.post('/api/v1/workflows').send({
      name: 'Dedup & Trim',
      nodes: [
        { id: 'n1', type: 'dataset_input' },
        { id: 'n2', type: 'trim_whitespace' },
        { id: 'n3', type: 'deduplicate_rows' },
      ],
      edges: [
        { source: 'n1', target: 'n2' },
        { source: 'n2', target: 'n3' },
      ],
    });
    expect(wfCreate.status).toBe(201);
    const workflowId = wfCreate.body.data.workflow._id as string;

    const wfRun = await agent.post(`/api/v1/workflows/${workflowId}/run`).send({ datasetId });
    expect(wfRun.status).toBe(201);
    expect(wfRun.body.data.execution.status).toBe('succeeded');

    const executions = await agent.get('/api/v1/workflows/executions');
    expect(executions.status).toBe(200);
    expect(executions.body.data.executions.length).toBeGreaterThanOrEqual(2);

    const overview = await agent.get('/api/v1/reports/overview');
    expect(overview.status).toBe(200);
    expect(overview.body.data.summary.totalDatasets).toBe(1);
  });
});
