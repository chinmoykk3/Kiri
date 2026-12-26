import { apiFetch } from './client.js';

export function getMe() {
  return apiFetch('/api/auth/me');
}

export function login(payload) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function register(payload) {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function logout() {
  return apiFetch('/api/auth/logout', { method: 'POST' });
}

export function verifyEmail(payload) {
  return apiFetch('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resendOtp(payload) {
  return apiFetch('/api/auth/resend-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function forgotPassword(payload) {
  return apiFetch('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resetPassword(payload) {
  return apiFetch('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function googleAuth(payload) {
  return apiFetch('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
