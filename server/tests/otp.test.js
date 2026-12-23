import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { OtpCode } from '../src/models/otpCode.model.js';
import * as emailService from '../src/services/email.service.js';
import { clearTestDb, startTestDb, stopTestDb } from './setup/testDb.js';

describe('Email OTP verification & password reset', () => {
  const sentEmails = [];
  let sendSpy;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret-otp';
    process.env.EMAIL_MODE = 'mock';
    process.env.NODE_ENV = 'test';
    await startTestDb();
  });

  beforeEach(async () => {
    sentEmails.length = 0;
    sendSpy = vi.spyOn(emailService, 'sendOtpEmail').mockImplementation(async (payload) => {
      sentEmails.push(payload);
      return { delivered: true, mode: 'mock' };
    });
    await Promise.all([User.init(), OtpCode.init()]);
  });

  afterEach(async () => {
    sendSpy.mockRestore();
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('sends a hashed OTP on signup and verifies the user email once', async () => {
    const app = createApp();
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Neha',
      email: 'neha@example.com',
      password: 'password123',
      role: 'buyer',
    });

    expect(reg.status).toBe(201);
    expect(reg.body.user.emailVerified).toBe(false);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].purpose).toBe('verify_email');
    const code = sentEmails[0].code;
    expect(code).toMatch(/^\d{6}$/);

    // Plaintext OTP must never be stored in MongoDB
    const stored = await OtpCode.findOne({ email: 'neha@example.com' }).lean();
    expect(stored.codeHash).not.toBe(code);
    expect(stored.codeHash).toHaveLength(64);

    // Verify succeeds and deletes OTP
    const verify = await request(app).post('/api/auth/verify-email').send({
      email: 'neha@example.com',
      code,
    });
    expect(verify.status).toBe(200);
    expect(verify.body.user.emailVerified).toBe(true);
    expect(await OtpCode.countDocuments()).toBe(0);

    // Replaying same OTP fails
    const replay = await request(app).post('/api/auth/verify-email').send({
      email: 'neha@example.com',
      code,
    });
    expect(replay.status).toBe(400);
  });

  it('locks out OTP after 5 wrong attempts and enforces 60s resend cooldown', async () => {
    const app = createApp();
    await request(app).post('/api/auth/register').send({
      name: 'Raj',
      email: 'raj@example.com',
      password: 'password123',
    });

    // Immediate resend hits cooldown
    const tooSoon = await request(app).post('/api/auth/resend-otp').send({
      email: 'raj@example.com',
      purpose: 'verify_email',
    });
    expect(tooSoon.status).toBe(429);
    expect(tooSoon.body.error.code).toBe('OTP_COOLDOWN');

    // 4 wrong attempts -> 400 INVALID_OTP; 5th -> 429 and deleted
    for (let i = 0; i < 4; i += 1) {
      const bad = await request(app).post('/api/auth/verify-email').send({
        email: 'raj@example.com',
        code: '000000',
      });
      expect(bad.status).toBe(400);
      expect(bad.body.error.code).toBe('INVALID_OTP');
    }

    const fifth = await request(app).post('/api/auth/verify-email').send({
      email: 'raj@example.com',
      code: '000000',
    });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe('OTP_TOO_MANY_ATTEMPTS');
    expect(await OtpCode.countDocuments()).toBe(0);
  });

  it('supports forgot-password and reset-password without leaking unknown emails', async () => {
    const app = createApp();
    await request(app).post('/api/auth/register').send({
      name: 'Ananya',
      email: 'ananya@example.com',
      password: 'oldPassword123',
    });
    sentEmails.length = 0;

    // Unknown email returns generic 200 and sends nothing
    const unknown = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@example.com' });
    expect(unknown.status).toBe(200);
    expect(sentEmails).toHaveLength(0);

    // Known email receives reset OTP
    const reqReset = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'ananya@example.com' });
    expect(reqReset.status).toBe(200);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].purpose).toBe('reset_password');

    const reset = await request(app).post('/api/auth/reset-password').send({
      email: 'ananya@example.com',
      code: sentEmails[0].code,
      newPassword: 'newPassword456',
    });
    expect(reset.status).toBe(200);

    // Old password rejected, new password succeeds
    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'ananya@example.com',
      password: 'oldPassword123',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'ananya@example.com',
      password: 'newPassword456',
    });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.user.emailVerified).toBe(true);
  });
});
