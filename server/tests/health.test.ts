import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('Health, OpenAPI & Error Handling API', () => {
  const app = createApp();

  it('GET /api/v1/health returns formatted health report and correlation ID header', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-correlation-id']).toBeTruthy();
    expect(res.body.success).toBe(true);
    expect(res.body.correlationId).toBe(res.headers['x-correlation-id']);
    expect(res.body.data).toMatchObject({
      service: 'datapilot-api',
      environment: 'test',
      capabilities: {
        csvParser: true,
        excelParser: true,
        transformations: true,
        authRoutesImplemented: true,
        datasetPipelineImplemented: true,
      },
    });
  });

  it('GET /api/v1/openapi.json serves OpenAPI 3 specification', async () => {
    const res = await request(app).get('/api/v1/openapi.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths).toHaveProperty('/auth/register');
    expect(res.body.paths).toHaveProperty('/datasets');
  });

  it('GET /api/v1/health validates query params via Zod', async () => {
    const res = await request(app).get('/api/v1/health?verbose=invalid');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns standardized 404 JSON for unknown routes', async () => {
    const res = await request(app).get('/api/v1/nonexistent');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
