import { apiFetch } from './client.js';

export function getMyStore() {
  return apiFetch('/api/vendor/store');
}

export function createMyStore(payload) {
  return apiFetch('/api/vendor/store', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMyStore(payload) {
  return apiFetch('/api/vendor/store', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function getMyProducts() {
  return apiFetch('/api/vendor/products');
}

export function createMyProduct(payload) {
  return apiFetch('/api/vendor/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMyProduct(id, payload) {
  return apiFetch(`/api/vendor/products/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteMyProduct(id) {
  return apiFetch(`/api/vendor/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function getMyOrders() {
  return apiFetch('/api/vendor/orders');
}

export function shipOrder(id) {
  return apiFetch(`/api/vendor/orders/${encodeURIComponent(id)}/ship`, {
    method: 'PATCH',
  });
}

export function getMyStats() {
  return apiFetch('/api/vendor/stats');
}

export function getMyBills(params = {}) {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.paymentMethod) qs.set('paymentMethod', params.paymentMethod);
  if (params.q) qs.set('q', params.q);
  const query = qs.toString();
  return apiFetch(`/api/vendor/bills${query ? `?${query}` : ''}`);
}

export function getMyBill(id) {
  return apiFetch(`/api/vendor/bills/${encodeURIComponent(id)}`);
}

export function createMyBill(payload, idempotencyKey) {
  return apiFetch('/api/vendor/bills', {
    method: 'POST',
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    body: JSON.stringify(payload),
  });
}

export function voidMyBill(id) {
  return apiFetch(`/api/vendor/bills/${encodeURIComponent(id)}/void`, {
    method: 'PATCH',
  });
}
