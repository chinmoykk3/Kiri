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
