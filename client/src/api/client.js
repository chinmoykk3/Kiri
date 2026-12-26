const CACHE_PREFIX = 'kiri_api_cache_v1:';
const memoryCache = new Map();
const inFlightRequests = new Map();

function readStorage(key) {
  try {
    const raw = window.sessionStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorage(key, entry) {
  try {
    window.sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Ignore sessionStorage quota or private-mode errors (memoryCache still works)
  }
}

function clearStorageCache() {
  try {
    const toRemove = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) toRemove.push(k);
    }
    toRemove.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

export function getCachedSync(path) {
  const entry = memoryCache.get(path) || readStorage(path);
  if (!entry) return null;
  if (!memoryCache.has(path)) {
    memoryCache.set(path, entry);
  }
  return entry.data;
}

export function invalidateApiCache(prefix = '') {
  if (!prefix) {
    memoryCache.clear();
    clearStorageCache();
    return;
  }
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) memoryCache.delete(key);
  }
  try {
    const toRemove = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX + prefix)) toRemove.push(k);
    }
    toRemove.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

export async function apiFetch(path, options = {}) {
  const { headers, ...rest } = options;
  const method = (rest.method || 'GET').toUpperCase();

  const res = await fetch(path, {
    credentials: 'include',
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const error = new Error(data?.error?.message || `Request failed (${res.status})`);
    error.status = res.status;
    error.code = data?.error?.code || 'REQUEST_ERROR';
    error.details = data?.error?.details ?? null;
    throw error;
  }

  // Keep cached catalog fresh after any vendor/admin/checkout write
  if (method !== 'GET' && !path.startsWith('/api/auth/')) {
    invalidateApiCache('/api/stores');
    invalidateApiCache('/api/products');
  }

  return data;
}

export function cachedGet(path, { ttlMs = 30_000, force = false } = {}) {
  if (!force) {
    const entry = memoryCache.get(path) || readStorage(path);
    if (entry && Date.now() - entry.savedAt < ttlMs) {
      if (!memoryCache.has(path)) {
        memoryCache.set(path, entry);
      }
      return Promise.resolve(entry.data);
    }
  }

  if (inFlightRequests.has(path)) {
    return inFlightRequests.get(path);
  }

  const promise = apiFetch(path)
    .then((data) => {
      const entry = { data, savedAt: Date.now() };
      memoryCache.set(path, entry);
      writeStorage(path, entry);
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(path);
    });

  inFlightRequests.set(path, promise);
  return promise;
}
