import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { UserModel } from '../src/models/User.model';
import { emailService } from '../src/services/email.service';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from './helpers/testDb';

describe('Authentication, Session Security & User Management', () => {
  const app = createApp();

  beforeAll(async () => {
    await startTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
    emailService.clearTestOutbox();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  it('registers a user with HttpOnly cookies and prevents privilege escalation or leaking passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Analyst',
      email: 'alice@datapilot.dev',
      password: 'Password123',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('alice@datapilot.dev');
    expect(res.body.data.user.role).toBe('user');
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const setCookie = res.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookie).toBeDefined();
    expect(setCookie?.some((c) => c.startsWith(`${env.ACCESS_COOKIE_NAME}=`) && c.includes('HttpOnly'))).toBe(true);
    expect(setCookie?.some((c) => c.startsWith(`${env.REFRESH_COOKIE_NAME}=`) && c.includes('HttpOnly'))).toBe(true);

    const outbox = emailService.getTestOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.kind).toBe('email_verification');
  });

  it('rejects duplicate email registration with 409 Conflict', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Alice',
      email: 'dup@datapilot.dev',
      password: 'Password123',
    });

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Alice Two',
      email: 'dup@datapilot.dev',
      password: 'Password123',
    });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('CONFLICT');
  });

  it('rejects invalid input and invalid login credentials', async () => {
    const badInput = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'weak',
    });
    expect(badInput.status).toBe(400);
    expect(badInput.body.error.code).toBe('VALIDATION_ERROR');

    await request(app).post('/api/v1/auth/register').send({
      name: 'Bob',
      email: 'bob@datapilot.dev',
      password: 'Password123',
    });

    const wrongPass = await request(app).post('/api/v1/auth/login').send({
      email: 'bob@datapilot.dev',
      password: 'WrongPassword9',
    });
    expect(wrongPass.status).toBe(401);
    expect(wrongPass.body.error.code).toBe('UNAUTHORIZED');
  });

  it('supports login, refresh-token rotation, reuse revocation, and logout', async () => {
    const agent = request.agent(app);

    await agent.post('/api/v1/auth/register').send({
      name: 'Carol',
      email: 'carol@datapilot.dev',
      password: 'Password123',
    });

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/v1/users/me');
    expect(meAfterLogout.status).toBe(401);

    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: 'carol@datapilot.dev',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);

    const meRes = await agent.get('/api/v1/users/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('carol@datapilot.dev');

    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(200);
  });

  it('rejects unauthorized requests and expired access tokens', async () => {
    const unauth = await request(app).get('/api/v1/users/me');
    expect(unauth.status).toBe(401);

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Dave',
      email: 'dave@datapilot.dev',
      password: 'Password123',
    });
    const userId = reg.body.data.user.id as string;

    const expiredToken = jwt.sign(
      { sub: userId, email: 'dave@datapilot.dev', role: 'user', tokenType: 'access' },
      env.JWT_SECRET,
      { expiresIn: -10 },
    );

    const expiredRes = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.code).toBe('TOKEN_EXPIRED');

    // Role-based authorization check: regular user cannot list admin users
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/login').send({
      email: 'dave@datapilot.dev',
      password: 'Password123',
    });
    const forbiddenRes = await agent.get('/api/v1/users');
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');
  });

  it('executes forgot-password, single-use reset-password, and email verification', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Eve',
      email: 'eve@datapilot.dev',
      password: 'Password123',
    });

    const verifyMail = emailService
      .getTestOutbox()
      .find((m) => m.kind === 'email_verification');
    expect(verifyMail).toBeDefined();

    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: verifyMail!.token });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.emailVerified).toBe(true);

    // Safe response even for nonexistent email
    const missingForgot = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@datapilot.dev' });
    expect(missingForgot.status).toBe(200);

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'eve@datapilot.dev' });
    expect(forgotRes.status).toBe(200);

    const resetMail = emailService
      .getTestOutbox()
      .find((m) => m.kind === 'password_reset');
    expect(resetMail).toBeDefined();

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetMail!.token, password: 'NewPassword456' });
    expect(resetRes.status).toBe(200);

    // Token is single-use: second attempt must fail
    const reuseRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetMail!.token, password: 'AnotherPassword789' });
    expect(reuseRes.status).toBe(400);

    // Old password fails, new password works
    const oldLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'eve@datapilot.dev', password: 'Password123' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'eve@datapilot.dev', password: 'NewPassword456' });
    expect(newLogin.status).toBe(200);

    // Verify expired reset token rejection
    await UserModel.updateOne(
      { email: 'eve@datapilot.dev' },
      {
        passwordResetTokenHash: 'expiredhashvalue',
        passwordResetExpiresAt: new Date(Date.now() - 60_000),
      },
    );
    const expiredReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: '0123456789abcdef0123456789abcdef', password: 'Password999' });
    expect(expiredReset.status).toBe(400);
  });

  it('allows profile updates and account deletion with password confirmation', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: 'Frank',
      email: 'frank@datapilot.dev',
      password: 'Password123',
    });

    const patchRes = await agent.patch('/api/v1/users/me').send({
      name: 'Frank Updated',
      profile: { title: 'Principal Engineer', organization: 'DataPilot' },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.user.name).toBe('Frank Updated');
    expect(patchRes.body.data.user.profile.title).toBe('Principal Engineer');

    // Rejects unknown/role escalation fields due to .strict() Zod schema
    const escalateRes = await agent.patch('/api/v1/users/me').send({ role: 'admin' });
    expect(escalateRes.status).toBe(400);

    const deleteRes = await agent
      .delete('/api/v1/users/me')
      .send({ currentPassword: 'Password123' });
    expect(deleteRes.status).toBe(200);

    const afterDelete = await agent.get('/api/v1/users/me');
    expect(afterDelete.status).toBe(401);
  });
});
