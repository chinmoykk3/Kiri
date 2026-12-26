import { COOKIE_NAME, getCookieOptions } from '../middleware/auth.js';
import {
  googleLoginOrRegister,
  loginUser,
  registerUser,
  requestPasswordReset,
  resendOtpCode,
  resetUserPassword,
  toPublicUser,
  verifyUserEmail,
} from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const register = asyncHandler(async (req, res) => {
  const { user, token, otpSent } = await registerUser(req.body);
  res.cookie(COOKIE_NAME, token, getCookieOptions());
  res.status(201).json({ user, otpSent });
});

export const googleAuth = asyncHandler(async (req, res) => {
  const { user, token, isNew } = await googleLoginOrRegister(req.body);
  res.cookie(COOKIE_NAME, token, getCookieOptions());
  res.status(isNew ? 201 : 200).json({ user, isNew });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const result = await verifyUserEmail(req.body);
  res.json(result);
});

export const resendOtp = asyncHandler(async (req, res) => {
  const result = await resendOtpCode(req.body);
  res.json(result);
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await requestPasswordReset(req.body);
  res.json(result);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await resetUserPassword(req.body);
  res.json(result);
});

export const login = asyncHandler(async (req, res) => {
  const { user, token } = await loginUser(req.body);
  res.cookie(COOKIE_NAME, token, getCookieOptions());
  res.json({ user });
});

export function logout(_req, res) {
  const opts = getCookieOptions();
  delete opts.maxAge;
  res.clearCookie(COOKIE_NAME, opts);
  res.json({ ok: true });
}

export function me(req, res) {
  res.json({ user: toPublicUser(req.user) });
}
