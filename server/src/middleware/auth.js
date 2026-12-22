import jwt from 'jsonwebtoken';
import { User } from '../models/user.model.js';
import { AppError } from './error.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const COOKIE_NAME = 'kiri_token';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set.');
  }
  return secret;
}

export function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SEVEN_DAYS_MS,
  };
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Please sign in to continue.');
  }

  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Session is invalid or expired.');
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Account no longer exists.');
  }

  req.user = user;
  next();
});

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHENTICATED', 'Please sign in to continue.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.')
      );
    }

    return next();
  };
}
