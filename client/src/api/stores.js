import { cachedGet, getCachedSync } from './client.js';

const STORES_PATH = '/api/stores';

export function getCachedStores() {
  return getCachedSync(STORES_PATH);
}

export function listStores(options) {
  return cachedGet(STORES_PATH, { ttlMs: 60_000, ...options });
}

export function getStorePath(slug) {
  return `/api/stores/${encodeURIComponent(slug)}`;
}

export function getCachedStoreBySlug(slug) {
  return getCachedSync(getStorePath(slug));
}

export function getStoreBySlug(slug, options) {
  return cachedGet(getStorePath(slug), { ttlMs: 30_000, ...options });
}
