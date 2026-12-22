export async function apiFetch(path, options = {}) {
  const { headers, ...rest } = options;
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

  return data;
}
