import { COOKIE_NAME, getCookieOptions } from '../middleware/auth.js';
import { loginUser, registerUser, toPublicUser } from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const register = asyncHandler(async (req, res) => {
  const { user, token } = await registerUser(req.body);
  res.cookie(COOKIE_NAME, token, getCookieOptions());
  res.status(201).json({ user });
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
