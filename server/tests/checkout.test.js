import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Order } from '../src/models/order.model.js';
import { Product } from '../src/models/product.model.js';
import { Store } from '../src/models/store.model.js';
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

async function seedApprovedStoreAndProduct(app, { slug, pricePaise = 50000, stock = 1 }) {
  const { agent: vendor, user } = await registerAgent(
    app,
    `Vendor ${slug}`,
    `${slug}@ex.com`,
    'vendor'
  );
  const store = await Store.create({
    ownerId: user.id,
    name: `Store ${slug}`,
    slug,
    status: 'approved',
  });
  const product = await Product.create({
    storeId: store._id,
    name: `Product ${slug}`,
    pricePaise,
    stock,
    reserved: 0,
    active: true,
  });
  return { vendor, store, product };
}

describe('Checkout & inventory lock (Phase 4)', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret-phase-4';
    process.env.RESERVATION_MINUTES = '10';
    process.env.NODE_ENV = 'test';
    await startTestDb();
  });

  beforeEach(async () => {
    await Promise.all([Order.init(), Product.init(), Store.init()]);
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('rejects qty 0, qty -1, and missing Idempotency-Key with 400', async () => {
    const app = createApp();
    const { product } = await seedApprovedStoreAndProduct(app, { slug: 'val-stall', stock: 5 });
    const { agent: buyer } = await registerAgent(app, 'Buyer', 'b@ex.com');

    const zero = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'key-zero')
      .send({ items: [{ productId: product._id.toString(), qty: 0 }] });
    expect(zero.status).toBe(400);

    const neg = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'key-neg')
      .send({ items: [{ productId: product._id.toString(), qty: -1 }] });
    expect(neg.status).toBe(400);

    const noKey = await buyer
      .post('/api/checkout')
      .send({ items: [{ productId: product._id.toString(), qty: 1 }] });
    expect(noKey.status).toBe(400);
  });

  it('ignores client-sent fake prices and uses server prices', async () => {
    const app = createApp();
    const { product } = await seedApprovedStoreAndProduct(app, {
      slug: 'price-stall',
      pricePaise: 99900,
      stock: 3,
    });
    const { agent: buyer } = await registerAgent(app, 'Buyer', 'price@ex.com');

    const res = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'key-price-check')
      .send({ items: [{ productId: product._id.toString(), qty: 2, pricePaise: 1 }] });

    expect(res.status).toBe(201);
    expect(res.body.order.totalPaise).toBe(199800);
    expect(res.body.order.items[0].pricePaise).toBe(99900);
    expect(res.body.order.status).toBe('pending');
  });

  it('allows exactly 1 of 10 parallel buyers to reserve the last item', async () => {
    const app = createApp();
    const { product } = await seedApprovedStoreAndProduct(app, { slug: 'last-item', stock: 1 });

    const buyers = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        registerAgent(app, `Buyer ${idx}`, `buyer${idx}@ex.com`)
      )
    );

    const responses = await Promise.all(
      buyers.map(({ agent }, idx) =>
        agent
          .post('/api/checkout')
          .set('Idempotency-Key', `parallel-key-${idx}`)
          .send({ items: [{ productId: product._id.toString(), qty: 1 }] })
      )
    );

    const succeeded = responses.filter((res) => res.status === 201);
    const outOfStock = responses.filter(
      (res) => res.status === 409 && res.body.error.code === 'OUT_OF_STOCK'
    );

    expect(succeeded).toHaveLength(1);
    expect(outOfStock).toHaveLength(9);

    const updated = await Product.findById(product._id).lean();
    expect(updated.stock).toBe(1);
    expect(updated.reserved).toBe(1);
    expect(updated.reserved).toBeLessThanOrEqual(updated.stock);
    expect(await Order.countDocuments()).toBe(1);
  });

  it('rolls back all reservations when one cart item is out of stock', async () => {
    const app = createApp();
    const { product: itemA } = await seedApprovedStoreAndProduct(app, {
      slug: 'stall-a',
      stock: 2,
    });
    const { product: itemB } = await seedApprovedStoreAndProduct(app, {
      slug: 'stall-b',
      stock: 0,
    });
    const { agent: buyer } = await registerAgent(app, 'Buyer', 'rollback@ex.com');

    const res = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'key-rollback')
      .send({
        items: [
          { productId: itemA._id.toString(), qty: 1 },
          { productId: itemB._id.toString(), qty: 1 },
        ],
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OUT_OF_STOCK');

    const freshA = await Product.findById(itemA._id).lean();
    expect(freshA.reserved).toBe(0);
    expect(await Order.countDocuments()).toBe(0);
  });

  it('returns existing order (200) on same idempotency key and 409 on payload mismatch', async () => {
    const app = createApp();
    const { product } = await seedApprovedStoreAndProduct(app, { slug: 'idem-stall', stock: 5 });
    const { agent: buyer } = await registerAgent(app, 'Buyer', 'idem@ex.com');

    const first = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'same-key-123')
      .send({ items: [{ productId: product._id.toString(), qty: 1 }] });
    expect(first.status).toBe(201);

    const replay = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'same-key-123')
      .send({ items: [{ productId: product._id.toString().toUpperCase(), qty: 1 }] });
    expect(replay.status).toBe(200);
    expect(replay.body.order.id).toBe(first.body.order.id);

    const mismatch = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'same-key-123')
      .send({ items: [{ productId: product._id.toString(), qty: 2 }] });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe('IDEMPOTENCY_MISMATCH');

    const fresh = await Product.findById(product._id).lean();
    expect(fresh.reserved).toBe(1);
    expect(await Order.countDocuments()).toBe(1);
  });

  it('deduplicates concurrent requests from the same buyer with the same idempotency key', async () => {
    const app = createApp();
    const { product } = await seedApprovedStoreAndProduct(app, {
      slug: 'race-idem',
      stock: 5,
    });
    const { agent: buyer } = await registerAgent(app, 'Race Buyer', 'race-buyer@ex.com');

    const [first, second] = await Promise.all([
      buyer
        .post('/api/checkout')
        .set('Idempotency-Key', 'concurrent-same-key')
        .send({ items: [{ productId: product._id.toString(), qty: 1 }] }),
      buyer
        .post('/api/checkout')
        .set('Idempotency-Key', 'concurrent-same-key')
        .send({ items: [{ productId: product._id.toString(), qty: 1 }] }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 201]);
    expect(first.body.order.id).toBe(second.body.order.id);

    const fresh = await Product.findById(product._id).lean();
    expect(fresh.reserved).toBe(1);
    expect(await Order.countDocuments()).toBe(1);
  });

  it('rejects checkout for pending or suspended stores and reserves nothing', async () => {
    const app = createApp();
    const { product: approvedItem } = await seedApprovedStoreAndProduct(app, {
      slug: 'ok-stall',
      stock: 3,
    });
    const { user: pendingVendor } = await registerAgent(app, 'Pending V', 'pv@ex.com', 'vendor');
    const pendingStore = await Store.create({
      ownerId: pendingVendor.id,
      name: 'Pending Stall',
      slug: 'pending-stall',
      status: 'pending',
    });
    const pendingProduct = await Product.create({
      storeId: pendingStore._id,
      name: 'Pending Item',
      pricePaise: 10000,
      stock: 5,
      reserved: 0,
      active: true,
    });
    const { agent: buyer } = await registerAgent(app, 'Buyer', 'pendbuyer@ex.com');

    const res = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'key-pending-store')
      .send({
        items: [
          { productId: approvedItem._id.toString(), qty: 1 },
          { productId: pendingProduct._id.toString(), qty: 1 },
        ],
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STORE_UNAVAILABLE');

    expect((await Product.findById(approvedItem._id).lean()).reserved).toBe(0);
    expect((await Product.findById(pendingProduct._id).lean()).reserved).toBe(0);
    expect(await Order.countDocuments()).toBe(0);
  });

  it('restricts order viewing to the owner and checkout to buyers', async () => {
    const app = createApp();
    const { vendor, product } = await seedApprovedStoreAndProduct(app, {
      slug: 'owner-stall',
      stock: 2,
    });
    const { agent: buyerA } = await registerAgent(app, 'Buyer A', 'ba@ex.com');
    const { agent: buyerB } = await registerAgent(app, 'Buyer B', 'bb@ex.com');

    const vendorTry = await vendor
      .post('/api/checkout')
      .set('Idempotency-Key', 'key-vendor')
      .send({ items: [{ productId: product._id.toString(), qty: 1 }] });
    expect(vendorTry.status).toBe(403);

    const created = await buyerA
      .post('/api/checkout')
      .set('Idempotency-Key', 'key-owner-a')
      .send({ items: [{ productId: product._id.toString(), qty: 1 }] });
    expect(created.status).toBe(201);

    const orderId = created.body.order.id;
    expect((await buyerA.get(`/api/orders/${orderId}`)).status).toBe(200);
    expect((await buyerB.get(`/api/orders/${orderId}`)).status).toBe(404);
    expect((await buyerA.get('/api/orders')).body.orders).toHaveLength(1);
    expect((await buyerB.get('/api/orders')).body.orders).toHaveLength(0);
  });
});
