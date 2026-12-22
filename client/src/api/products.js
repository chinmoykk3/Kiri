import { apiFetch } from './client.js';

export function listProducts({ q = '', store = '', page = 1, limit = 12 } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (store) params.set('store', store);
  params.set('page', String(page));
  params.set('limit', String(limit));
  return apiFetch(`/api/products?${params.toString()}`);
}
