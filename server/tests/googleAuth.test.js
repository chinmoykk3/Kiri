import { OAuth2Client } from 'google-auth-library';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { COOKIE_NAME } from '../src/middleware/auth.js';
import { clearTestDb, startTestDb, stopTestDb } from './setup/testDb.js';

describe('Google Sign-In (POST /api/auth/google)', () => {
  let verifySpy;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret-google';
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
    process.env.EMAIL_MODE = 'mock';
    process.env.NODE_ENV = 'test';
    await startTestDb();
  });

  beforeEach(async () => {
    await User.init();
  });

  afterEach(async () => {
    if (verifySpy) {
      verifySpy.mockRestore();
      verifySpy = undefined;
    }
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('creates a verified vendor account via Google and sets httpOnly cookie', async () => {
    verifySpy = vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
      getPayload: () => ({
        sub: 'google-sub-12345',
        email: 'maya.google@example.com',
        email_verified: true,
        name: 'Maya Google',
      }),
    });

    const app = createApp();
    const res = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'x'.repeat(30), role: 'vendor' });

    expect(res.status).toBe(201);
    expect(res.body.isNew).toBe(true);
    expect(res.body.user).toMatchObject({
      email: 'maya.google@example.com',
      role: 'vendor',
      emailVerified: true,
    });
    expect(res.headers['set-cookie']?.join(';')).toContain(`${COOKIE_NAME}=`);

    // Password login on Google-only account returns clean 401
    const pwTry = await request(app).post('/api/auth/login').send({
      email: 'maya.google@example.com',
      password: 'any-password',
    });
    expect(pwTry.status).toBe(401);
  });

  it('links Google to an existing user without overwriting their role and rejects admin role', async () => {
    const app = createApp();

    const adminTry = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'x'.repeat(30), role: 'admin' });
    expect(adminTry.status).toBe(400);

    await request(app).post('/api/auth/register').send({
      name: 'Existing Buyer',
      email: 'existing@example.com',
      password: 'password123',
      role: 'buyer',
    });

    verifySpy = vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
      getPayload: () => ({
        sub: 'google-sub-existing',
        email: 'existing@example.com',
        email_verified: true,
        name: 'Existing Buyer',
      }),
    });

    const res = await request(app)
      .post('/api/auth/google')
      .send({ credential: 'x'.repeat(30), role: 'vendor' });

    expect(res.status).toBe(200);
    expect(res.body.isNew).toBe(false);
    expect(res.body.user.role).toBe('buyer');
    expect(res.body.user.emailVerified).toBe(true);
  });

  it('rejects unverified Google email with 401', async () => {
    verifySpy = vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
      getPayload: () => ({
        sub: 'google-sub-unverified',
        email: 'unverified@example.com',
        email_verified: false,
      }),
    });

    const res = await request(createApp())
      .post('/api/auth/google')
      .send({ credential: 'x'.repeat(30) });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNVERIFIED_GOOGLE_EMAIL');
  });
});
