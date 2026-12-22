import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { COOKIE_NAME, requireAuth, requireRole } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/error.js';
import { clearTestDb, startTestDb, stopTestDb } from './setup/testDb.js';

describe('Auth & roles (Phase 1)', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret-phase-1';
    process.env.NODE_ENV = 'test';
    await startTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('registers a buyer, sets an httpOnly cookie, and returns /api/auth/me without passwordHash', async () => {
    const agent = request.agent(createApp());

    const reg = await agent.post('/api/auth/register').send({
      name: 'Asha Rao',
      email: 'Asha@Example.com',
      password: 'password123',
      role: 'buyer',
    });

    expect(reg.status).toBe(201);
    expect(reg.body.user).toMatchObject({
      name: 'Asha Rao',
      email: 'asha@example.com',
      role: 'buyer',
    });
    expect(reg.body.user.passwordHash).toBeUndefined();
    const setCookie = reg.headers['set-cookie']?.join(';') || '';
    expect(setCookie).toContain(`${COOKIE_NAME}=`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('asha@example.com');
  });

  it('registers a vendor account', async () => {
    const res = await request(createApp()).post('/api/auth/register').send({
      name: 'Vikram Patel',
      email: 'vikram@example.com',
      password: 'password123',
      role: 'vendor',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('vendor');
  });

  it('rejects duplicate email with 409 (case-insensitive)', async () => {
    const app = createApp();
    await request(app).post('/api/auth/register').send({
      name: 'First',
      email: 'dup@example.com',
      password: 'password123',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Second',
      email: '  DUP@Example.COM ',
      password: 'password123',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('rejects registering as admin with 400', async () => {
    const res = await request(createApp()).post('/api/auth/register').send({
      name: 'Sneaky',
      email: 'sneaky@example.com',
      password: 'password123',
      role: 'admin',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in with valid credentials and rejects bad password with 401', async () => {
    const agent = request.agent(createApp());
    await agent.post('/api/auth/register').send({
      name: 'Meera',
      email: 'meera@example.com',
      password: 'password123',
    });

    const bad = await request(createApp()).post('/api/auth/login').send({
      email: 'meera@example.com',
      password: 'wrong-password',
    });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');

    const ok = await request(createApp()).post('/api/auth/login').send({
      email: 'meera@example.com',
      password: 'password123',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe('meera@example.com');
  });

  it('logs out and clears session cookie', async () => {
    const agent = request.agent(createApp());
    await agent.post('/api/auth/register').send({
      name: 'Dev',
      email: 'dev@example.com',
      password: 'password123',
    });

    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(200);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });

  it('returns 401 when unauthenticated or token is invalid', async () => {
    const app = createApp();

    const noCookie = await request(app).get('/api/auth/me');
    expect(noCookie.status).toBe(401);

    const badCookie = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [`${COOKIE_NAME}=not-a-valid-jwt`]);
    expect(badCookie.status).toBe(401);
  });

  it('enforces requireRole: buyer gets 403 and admin gets 200', async () => {
    const testApp = express();
    testApp.use(cookieParser());
    testApp.get('/admin-only', requireAuth, requireRole('admin'), (_req, res) => {
      res.json({ ok: true });
    });
    testApp.use(errorHandler);

    const mainApp = createApp();
    const buyerReg = await request(mainApp).post('/api/auth/register').send({
      name: 'Buyer One',
      email: 'buyer1@example.com',
      password: 'password123',
      role: 'buyer',
    });
    const buyerCookie = buyerReg.headers['set-cookie'];

    const buyerRes = await request(testApp).get('/admin-only').set('Cookie', buyerCookie);
    expect(buyerRes.status).toBe(403);
    expect(buyerRes.body.error.code).toBe('FORBIDDEN');

    const passwordHash = await bcrypt.hash('adminPass123!', 10);
    await User.create({
      name: 'Admin User',
      email: 'admin@kiri.local',
      passwordHash,
      role: 'admin',
    });

    const adminLogin = await request(mainApp).post('/api/auth/login').send({
      email: 'admin@kiri.local',
      password: 'adminPass123!',
    });
    const adminRes = await request(testApp)
      .get('/admin-only')
      .set('Cookie', adminLogin.headers['set-cookie']);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toEqual({ ok: true });
  });
});
