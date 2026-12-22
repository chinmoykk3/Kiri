import { apiFetch } from './client.js';

export function getAdminStats() {
  return apiFetch('/api/admin/stats');
}

export function getAdminStores() {
  return apiFetch('/api/admin/stores');
}

export function setStoreStatus(id, status) {
  return apiFetch(`/api/admin/stores/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
