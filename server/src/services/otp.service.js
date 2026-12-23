import crypto from 'node:crypto';
import { OtpCode } from '../models/otpCode.model.js';
import { AppError } from '../middleware/error.js';
import { getJwtSecret } from '../middleware/auth.js';
import { sendOtpEmail } from './email.service.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashOtp(email, purpose, code) {
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${email}:${purpose}:${code}`)
    .digest('hex');
}

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export async function issueOtp({ email, purpose, enforceCooldown = false }) {
  const normalizedEmail = email.trim().toLowerCase();
  const now = new Date();

  if (enforceCooldown) {
    const existing = await OtpCode.findOne({ email: normalizedEmail, purpose }).lean();
    if (existing && now.getTime() - new Date(existing.sentAt).getTime() < RESEND_COOLDOWN_MS) {
      throw new AppError(
        429,
        'OTP_COOLDOWN',
        'Please wait a minute before requesting another code.'
      );
    }
  }

  const code = generateOtpCode();
  const codeHash = hashOtp(normalizedEmail, purpose, code);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  await OtpCode.findOneAndUpdate(
    { email: normalizedEmail, purpose },
    {
      $set: {
        codeHash,
        attempts: 0,
        sentAt: now,
        expiresAt,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  await sendOtpEmail({ to: normalizedEmail, code, purpose });
  return { expiresAt };
}

export async function verifyOtp({ email, purpose, code }) {
  const normalizedEmail = email.trim().toLowerCase();
  const record = await OtpCode.findOne({ email: normalizedEmail, purpose });

  if (!record || record.expiresAt.getTime() <= Date.now()) {
    if (record) {
      await OtpCode.deleteOne({ _id: record._id });
    }
    throw new AppError(400, 'OTP_EXPIRED', 'Code is invalid or expired. Request a new code.');
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    await OtpCode.deleteOne({ _id: record._id });
    throw new AppError(
      429,
      'OTP_TOO_MANY_ATTEMPTS',
      'Too many invalid attempts. Request a new code.'
    );
  }

  const expectedHex = record.codeHash;
  const providedHex = hashOtp(normalizedEmail, purpose, String(code).trim());
  const matches = crypto.timingSafeEqual(
    Buffer.from(expectedHex, 'hex'),
    Buffer.from(providedHex, 'hex')
  );

  if (!matches) {
    const nextAttempts = record.attempts + 1;
    if (nextAttempts >= MAX_ATTEMPTS) {
      await OtpCode.deleteOne({ _id: record._id });
      throw new AppError(
        429,
        'OTP_TOO_MANY_ATTEMPTS',
        'Too many invalid attempts. Request a new code.'
      );
    }
    await OtpCode.updateOne({ _id: record._id }, { $inc: { attempts: 1 } });
    throw new AppError(
      400,
      'INVALID_OTP',
      `Incorrect code. ${MAX_ATTEMPTS - nextAttempts} attempt(s) left.`
    );
  }

  await OtpCode.deleteOne({ _id: record._id });
  return true;
}
