import { apiFetch } from './client.js';

export function createCheckout(items, idempotencyKey) {
  return apiFetch('/api/checkout', {
    method: 'POST',
    headers: {
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ items }),
  });
}

export function listOrders() {
  return apiFetch('/api/orders');
}

export function getOrder(orderId) {
  return apiFetch(`/api/orders/${encodeURIComponent(orderId)}`);
}

export function simulateMockPayment(orderId, outcome) {
  return apiFetch('/api/mock-gateway/pay', {
    method: 'POST',
    body: JSON.stringify({ orderId, outcome }),
  });
}

export function replayMockWebhook(orderId) {
  return apiFetch('/api/mock-gateway/replay', {
    method: 'POST',
    body: JSON.stringify({ orderId }),
  });
}
