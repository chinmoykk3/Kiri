import { cachedGet, getCachedSync } from './client.js';

function buildProductsPath({ q = '', store = '', page = 1, limit = 12 } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (store) params.set('store', store);
  params.set('page', String(page));
  params.set('limit', String(limit));
  return `/api/products?${params.toString()}`;
}

export function getCachedProducts(query) {
  return getCachedSync(buildProductsPath(query));
}

export function listProducts(query = {}, options) {
  return cachedGet(buildProductsPath(query), { ttlMs: 30_000, ...options });
}
