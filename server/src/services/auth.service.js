import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { User } from '../models/user.model.js';
import { AppError } from '../middleware/error.js';
import { getJwtSecret } from '../middleware/auth.js';
import { issueOtp, verifyOtp } from './otp.service.js';

const SALT_ROUNDS = 10;
const googleClient = new OAuth2Client();

export function toPublicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified !== false,
    createdAt: user.createdAt,
  };
}

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, getJwtSecret(), {
    expiresIn: '7d',
  });
}

export async function registerUser({ name, email, password, role }) {
  if (role === 'admin') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Admin accounts cannot be self-registered.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  let user;
  try {
    user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      emailVerified: false,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(409, 'EMAIL_TAKEN', 'An account with that email already exists.');
    }
    throw err;
  }

  let otpSent = true;
  try {
    await issueOtp({ email: normalizedEmail, purpose: 'verify_email' });
  } catch (err) {
    otpSent = false;
    console.error('[auth] Failed to send signup OTP email:', err.message);
  }

  return {
    user: toPublicUser(user),
    token: signToken(user),
    otpSent,
  };
}

export async function verifyUserEmail({ email, code }) {
  const normalizedEmail = email.trim().toLowerCase();
  await verifyOtp({ email: normalizedEmail, purpose: 'verify_email', code });

  const user = await User.findOneAndUpdate(
    { email: normalizedEmail },
    { $set: { emailVerified: true } },
    { returnDocument: 'after' }
  );
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Account not found.');
  }

  return { user: toPublicUser(user) };
}

export async function resendOtpCode({ email, purpose }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).lean();

  if (!user) {
    return { ok: true };
  }
  if (purpose === 'verify_email' && user.emailVerified !== false) {
    return { ok: true };
  }

  await issueOtp({ email: normalizedEmail, purpose, enforceCooldown: true });
  return { ok: true };
}

export async function requestPasswordReset({ email }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).lean();

  if (!user) {
    return { ok: true };
  }

  await issueOtp({ email: normalizedEmail, purpose: 'reset_password', enforceCooldown: true });
  return { ok: true };
}

export async function resetUserPassword({ email, code, newPassword }) {
  const normalizedEmail = email.trim().toLowerCase();
  await verifyOtp({ email: normalizedEmail, purpose: 'reset_password', code });

  const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  const updated = await User.findOneAndUpdate(
    { email: normalizedEmail },
    { $set: { passwordHash, emailVerified: true } },
    { returnDocument: 'after' }
  );
  if (!updated) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Account not found.');
  }

  return { ok: true };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user || !user.passwordHash) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  return {
    user: toPublicUser(user),
    token: signToken(user),
  };
}

export async function googleLoginOrRegister({ credential, role = 'buyer' }) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new AppError(503, 'GOOGLE_AUTH_DISABLED', 'Google sign-in is not configured yet.');
  }

  if (role === 'admin') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Admin accounts cannot be self-registered.');
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    payload = ticket.getPayload();
  } catch {
    throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Invalid or expired Google sign-in token.');
  }

  if (!payload?.sub || !payload?.email) {
    throw new AppError(401, 'INVALID_GOOGLE_TOKEN', 'Google account details are incomplete.');
  }
  if (!payload.email_verified) {
    throw new AppError(401, 'UNVERIFIED_GOOGLE_EMAIL', 'Please verify your Google email first.');
  }

  const normalizedEmail = payload.email.trim().toLowerCase();
  const googleId = payload.sub;

  let user = await User.findOne({ $or: [{ googleId }, { email: normalizedEmail }] });
  let isNew = false;

  if (user) {
    let changed = false;
    if (!user.googleId) {
      user.googleId = googleId;
      changed = true;
    }
    if (!user.emailVerified) {
      user.emailVerified = true;
      changed = true;
    }
    if (changed) {
      await user.save();
    }
  } else {
    const displayName = (payload.name || normalizedEmail.split('@')[0] || 'Kiri User')
      .trim()
      .slice(0, 100);
    user = await User.create({
      name: displayName.length >= 2 ? displayName : `${displayName} User`,
      email: normalizedEmail,
      googleId,
      role,
      emailVerified: true,
    });
    isNew = true;
  }

  return {
    user: toPublicUser(user),
    token: signToken(user),
    isNew,
  };
}
