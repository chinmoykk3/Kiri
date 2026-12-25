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

export function getAdminUsers() {
  return apiFetch('/api/admin/users');
}

export function deleteAdminUser(id) {
  return apiFetch(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function getAdminProducts() {
  return apiFetch('/api/admin/products');
}

export function deleteAdminProduct(id) {
  return apiFetch(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function setAdminProductActive(id, active) {
  return apiFetch(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ active }),
  });
}

export function getAdminOrders() {
  return apiFetch('/api/admin/orders');
}

export function markAdminOrderRefunded(id) {
  return apiFetch(`/api/admin/orders/${encodeURIComponent(id)}/refund`, {
    method: 'PATCH',
  });
}
