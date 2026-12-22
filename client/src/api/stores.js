import { apiFetch } from './client.js';

export function listStores() {
  return apiFetch('/api/stores');
}

export function getStoreBySlug(slug) {
  return apiFetch(`/api/stores/${encodeURIComponent(slug)}`);
}
