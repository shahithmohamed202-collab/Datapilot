import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { UserModel } from '../src/models/User.model';

describe('Database Failure Resilience', () => {
  const app = createApp();

  it('reports degraded database status on /api/v1/health when MongoDB is disconnected', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.data.database.connected).toBe(false);
  });

  it('handles unexpected database errors cleanly without leaking internal details', async () => {
    const findSpy = vi.spyOn(UserModel, 'findOne').mockReturnValueOnce({
      select: vi.fn().mockRejectedValueOnce(
        new Error('MongoNetworkError: connection refused internal-host:27017'),
      ),
    } as never);

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'user@datapilot.dev',
      password: 'Password123',
    });

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(res.body.error.message).not.toContain('internal-host');

    findSpy.mockRestore();
  });
});
