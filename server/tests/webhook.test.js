import crypto from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Order } from '../src/models/order.model.js';
import { Product } from '../src/models/product.model.js';
import { Store } from '../src/models/store.model.js';
import { WebhookEvent } from '../src/models/webhookEvent.model.js';
import { expireReservations } from '../src/jobs/expireReservations.js';
import { signWebhookPayload } from '../src/services/payment.service.js';
import { clearTestDb, startTestDb, stopTestDb } from './setup/testDb.js';

async function registerAgent(app, name, email, role = 'buyer') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    name,
    email,
    password: 'password123',
    role,
  });
  expect(res.status).toBe(201);
  return { agent, user: res.body.user };
}

async function createPendingOrder(app, { slug, stock = 5, qty = 1 }) {
  const { user: vendor } = await registerAgent(app, `Vendor ${slug}`, `${slug}@ex.com`, 'vendor');
  const store = await Store.create({
    ownerId: vendor.id,
    name: `Store ${slug}`,
    slug,
    status: 'approved',
  });
  const product = await Product.create({
    storeId: store._id,
    name: `Product ${slug}`,
    pricePaise: 30000,
    stock,
    reserved: 0,
    active: true,
  });
  const { agent: buyer } = await registerAgent(app, `Buyer ${slug}`, `b-${slug}@ex.com`, 'buyer');
  const res = await buyer
    .post('/api/checkout')
    .set('Idempotency-Key', `key-${slug}`)
    .send({ items: [{ productId: product._id.toString(), qty }] });
  expect(res.status).toBe(201);
  return { buyer, product, order: res.body.order };
}

async function postRawWebhook(app, event, signatureOverride) {
  const raw = JSON.stringify(event);
  const signature = signatureOverride ?? signWebhookPayload(Buffer.from(raw, 'utf8'));
  return request(app)
    .post('/api/webhooks/payment')
    .set('Content-Type', 'application/json')
    .set('X-Kiri-Signature', signature)
    .send(raw);
}

describe('Webhooks, mock gateway & expiry (Phase 5)', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret-phase-5';
    process.env.WEBHOOK_SECRET = 'test-webhook-secret-phase-5';
    process.env.PAYMENTS_MODE = 'mock';
    process.env.RESERVATION_MINUTES = '10';
    process.env.NODE_ENV = 'test';
    await startTestDb();
  });

  beforeEach(async () => {
    process.env.PAYMENTS_MODE = 'mock';
    await Promise.all([Order.init(), Product.init(), Store.init(), WebhookEvent.init()]);
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('rejects bad or missing webhook signature with 401 and changes nothing', async () => {
    const app = createApp();
    const { product, order } = await createPendingOrder(app, { slug: 'badsig', stock: 3, qty: 1 });

    const event = {
      eventId: 'evt_bad_sig',
      type: 'payment.succeeded',
      orderId: order.id,
    };

    const badSig = '0'.repeat(64);
    const res = await postRawWebhook(app, event, badSig);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_SIGNATURE');

    const freshOrder = await Order.findById(order.id).lean();
    const freshProduct = await Product.findById(product._id).lean();
    expect(freshOrder.status).toBe('pending');
    expect(freshProduct.stock).toBe(3);
    expect(freshProduct.reserved).toBe(1);
    expect(await WebhookEvent.countDocuments()).toBe(0);
  });

  it('deduplicates repeated webhook events and deducts stock only once', async () => {
    const app = createApp();
    const { buyer, product, order } = await createPendingOrder(app, {
      slug: 'dup-evt',
      stock: 5,
      qty: 2,
    });

    const pay = await buyer
      .post('/api/mock-gateway/pay')
      .send({ orderId: order.id, outcome: 'pay' });
    expect(pay.status).toBe(200);
    expect(pay.body.order.status).toBe('paid');
    expect(pay.body.webhook.duplicate).toBe(false);

    const replay = await buyer.post('/api/mock-gateway/replay').send({ orderId: order.id });
    expect(replay.status).toBe(200);
    expect(replay.body.webhook.duplicate).toBe(true);
    expect(replay.body.order.status).toBe('paid');

    // Also test direct raw HTTP webhook replay with exact eventId
    const rawReplay = await postRawWebhook(app, pay.body.event);
    expect(rawReplay.status).toBe(200);
    expect(rawReplay.body.duplicate).toBe(true);

    const freshProduct = await Product.findById(product._id).lean();
    expect(freshProduct.stock).toBe(3);
    expect(freshProduct.reserved).toBe(0);
  });

  it('releases reserved stock when payment fails', async () => {
    const app = createApp();
    const { buyer, product, order } = await createPendingOrder(app, {
      slug: 'fail-pay',
      stock: 4,
      qty: 2,
    });

    const res = await buyer
      .post('/api/mock-gateway/pay')
      .send({ orderId: order.id, outcome: 'fail' });
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('failed');

    const freshProduct = await Product.findById(product._id).lean();
    expect(freshProduct.stock).toBe(4);
    expect(freshProduct.reserved).toBe(0);
  });

  it('expires overdue holds and marks late success as refund_required without changing stock', async () => {
    const app = createApp();
    const { product, order } = await createPendingOrder(app, {
      slug: 'expire-me',
      stock: 2,
      qty: 1,
    });

    await Order.findByIdAndUpdate(order.id, {
      $set: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const count = await expireReservations();
    expect(count).toBe(1);

    let freshOrder = await Order.findById(order.id).lean();
    let freshProduct = await Product.findById(product._id).lean();
    expect(freshOrder.status).toBe('expired');
    expect(freshProduct.stock).toBe(2);
    expect(freshProduct.reserved).toBe(0);

    // Late success arrives after expiry -> refund_required, stock untouched
    const late = await postRawWebhook(app, {
      eventId: `evt_${crypto.randomUUID()}`,
      type: 'payment.succeeded',
      orderId: order.id,
    });
    expect(late.status).toBe(200);
    expect(late.body.outcome).toBe('refund_required');

    freshOrder = await Order.findById(order.id).lean();
    freshProduct = await Product.findById(product._id).lean();
    expect(freshOrder.status).toBe('refund_required');
    expect(freshProduct.stock).toBe(2);
    expect(freshProduct.reserved).toBe(0);
  });

  it('treats late failure webhook after paid or expired as a 200 no-op', async () => {
    const app = createApp();
    const { buyer, product, order } = await createPendingOrder(app, {
      slug: 'late-fail',
      stock: 5,
      qty: 1,
    });

    await buyer.post('/api/mock-gateway/pay').send({ orderId: order.id, outcome: 'pay' });

    const lateFail = await postRawWebhook(app, {
      eventId: `evt_${crypto.randomUUID()}`,
      type: 'payment.failed',
      orderId: order.id,
    });
    expect(lateFail.status).toBe(200);
    expect(lateFail.body.outcome).toBe('no_op');

    const freshOrder = await Order.findById(order.id).lean();
    const freshProduct = await Product.findById(product._id).lean();
    expect(freshOrder.status).toBe('paid');
    expect(freshProduct.stock).toBe(4);
    expect(freshProduct.reserved).toBe(0);
  });

  it('returns 404 for mock gateway outside mock mode and enforces order ownership', async () => {
    const app = createApp();
    const { order } = await createPendingOrder(app, { slug: 'mock-off', stock: 3, qty: 1 });
    const { agent: otherBuyer } = await registerAgent(app, 'Other', 'other-buyer@ex.com', 'buyer');

    const otherTry = await otherBuyer
      .post('/api/mock-gateway/pay')
      .send({ orderId: order.id, outcome: 'pay' });
    expect(otherTry.status).toBe(404);

    process.env.PAYMENTS_MODE = 'live';
    const disabledPay = await otherBuyer
      .post('/api/mock-gateway/pay')
      .send({ orderId: order.id, outcome: 'pay' });
    expect(disabledPay.status).toBe(404);

    const disabledReplay = await otherBuyer
      .post('/api/mock-gateway/replay')
      .send({ orderId: order.id });
    expect(disabledReplay.status).toBe(404);
  });
});
