import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Store } from '../src/models/store.model.js';
import { Product } from '../src/models/product.model.js';
import { Invoice } from '../src/models/invoice.model.js';
import { Order } from '../src/models/order.model.js';
import { clearTestDb, startTestDb, stopTestDb } from './setup/testDb.js';

async function registerAgent(app, name, email, role) {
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

describe('Offline store billing (POS)', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret-billing';
    process.env.WEBHOOK_SECRET = 'test-webhook-secret-billing';
    process.env.PAYMENTS_MODE = 'mock';
    process.env.RESERVATION_MINUTES = '10';
    process.env.NODE_ENV = 'test';
    await startTestDb();
  });

  beforeEach(async () => {
    await Promise.all([Invoice.init(), Order.init(), Product.init(), Store.init()]);
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('creates an offline bill, deducts stock, computes tax/change, and updates vendor stats', async () => {
    const app = createApp();
    const { agent: vendor, user } = await registerAgent(app, 'Maya', 'maya@pos.local', 'vendor');
    const store = await Store.create({
      ownerId: user.id,
      name: 'Maya Crafts',
      slug: 'maya-crafts',
      status: 'approved',
    });
    const prod = await Product.create({
      storeId: store._id,
      name: 'Clay Lamp',
      pricePaise: 50000,
      stock: 5,
      reserved: 0,
      active: true,
    });

    // 2x Clay Lamp (100000) + 1x Gift wrap (5000) = 105000
    // - discount 5000 = 100000 taxable + 18% GST (18000) = 118000 total
    const createRes = await vendor
      .post('/api/vendor/bills')
      .set('Idempotency-Key', 'bill-key-1')
      .send({
        items: [
          { productId: prod._id.toString(), qty: 2 },
          { productId: null, name: 'Gift wrap', pricePaise: 5000, qty: 1 },
        ],
        customerName: 'Aarav',
        customerPhone: '9876543210',
        paymentMethod: 'cash',
        discountPaise: 5000,
        taxRatePercent: 18,
        amountTenderedPaise: 120000,
      });

    expect(createRes.status).toBe(201);
    const { bill } = createRes.body;
    expect(bill.invoiceNumber).toMatch(/^INV-\d{8}-[A-F0-9]{6}$/);
    expect(bill.subtotalPaise).toBe(105000);
    expect(bill.discountPaise).toBe(5000);
    expect(bill.taxPaise).toBe(18000);
    expect(bill.totalPaise).toBe(118000);
    expect(bill.changePaise).toBe(2000);
    expect(bill.status).toBe('paid');

    const freshProd = await Product.findById(prod._id).lean();
    expect(freshProd.stock).toBe(3);

    // Vendor stats include offline totals without changing online revenuePaise
    const statsRes = await vendor.get('/api/vendor/stats');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.revenuePaise).toBe(0);
    expect(statsRes.body.offlineRevenuePaise).toBe(118000);
    expect(statsRes.body.offlineBillsCount).toBe(1);
    expect(statsRes.body.offlineUnitsSold).toBe(3);
    expect(statsRes.body.combinedRevenuePaise).toBe(118000);

    // List summary reports payment method split
    const listRes = await vendor.get('/api/vendor/bills');
    expect(listRes.status).toBe(200);
    expect(listRes.body.bills).toHaveLength(1);
    expect(listRes.body.summary.byPaymentMethod.cash).toBe(118000);
  });

  it('refuses to sell stock currently reserved in an online checkout', async () => {
    const app = createApp();
    const { agent: vendor, user } = await registerAgent(
      app,
      'Vendor Two',
      'v2@pos.local',
      'vendor'
    );
    const store = await Store.create({
      ownerId: user.id,
      name: 'Studio',
      slug: 'studio-pos',
      status: 'approved',
    });
    const prodA = await Product.create({
      storeId: store._id,
      name: 'Notebook',
      pricePaise: 20000,
      stock: 5,
      reserved: 0,
      active: true,
    });
    const prodB = await Product.create({
      storeId: store._id,
      name: 'Last Pen',
      pricePaise: 15000,
      stock: 2,
      reserved: 2, // all held by online buyer
      active: true,
    });

    const res = await vendor.post('/api/vendor/bills').send({
      items: [
        { productId: prodA._id.toString(), qty: 1 },
        { productId: prodB._id.toString(), qty: 1 },
      ],
      paymentMethod: 'upi',
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OUT_OF_STOCK');

    // Transaction aborted: prodA stock must remain untouched
    expect((await Product.findById(prodA._id).lean()).stock).toBe(5);
    expect((await Product.findById(prodB._id).lean()).stock).toBe(2);
    expect(await Invoice.countDocuments()).toBe(0);
  });

  it('handles idempotency replay and payload mismatch safely', async () => {
    const app = createApp();
    const { agent: vendor, user } = await registerAgent(app, 'Idem', 'idem@pos.local', 'vendor');
    const store = await Store.create({
      ownerId: user.id,
      name: 'Idem Shop',
      slug: 'idem-shop',
      status: 'approved',
    });
    const prod = await Product.create({
      storeId: store._id,
      name: 'Bottle',
      pricePaise: 30000,
      stock: 4,
      reserved: 0,
      active: true,
    });

    const payload = {
      items: [{ productId: prod._id.toString(), qty: 2 }],
      paymentMethod: 'card',
    };

    const first = await vendor
      .post('/api/vendor/bills')
      .set('Idempotency-Key', 'same-pos-key')
      .send(payload);
    expect(first.status).toBe(201);

    const replay = await vendor
      .post('/api/vendor/bills')
      .set('Idempotency-Key', 'same-pos-key')
      .send(payload);
    expect(replay.status).toBe(200);
    expect(replay.body.idempotentReplay).toBe(true);
    expect(replay.body.bill.id).toBe(first.body.bill.id);
    expect((await Product.findById(prod._id).lean()).stock).toBe(2);

    const mismatch = await vendor
      .post('/api/vendor/bills')
      .set('Idempotency-Key', 'same-pos-key')
      .send({ ...payload, paymentMethod: 'cash' });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error.code).toBe('IDEMPOTENCY_MISMATCH');
  });

  it('voids a bill, restores catalog stock, and blocks double-void', async () => {
    const app = createApp();
    const { agent: vendor, user } = await registerAgent(app, 'Void', 'void@pos.local', 'vendor');
    const store = await Store.create({
      ownerId: user.id,
      name: 'Void Shop',
      slug: 'void-shop',
      status: 'approved',
    });
    const prod = await Product.create({
      storeId: store._id,
      name: 'Tray',
      pricePaise: 40000,
      stock: 3,
      reserved: 0,
      active: true,
    });

    const created = await vendor.post('/api/vendor/bills').send({
      items: [{ productId: prod._id.toString(), qty: 2 }],
      paymentMethod: 'upi',
    });
    expect(created.status).toBe(201);
    expect((await Product.findById(prod._id).lean()).stock).toBe(1);

    const billId = created.body.bill.id;
    const voided = await vendor.patch(`/api/vendor/bills/${billId}/void`);
    expect(voided.status).toBe(200);
    expect(voided.body.bill.status).toBe('void');
    expect((await Product.findById(prod._id).lean()).stock).toBe(3);

    const statsAfter = await vendor.get('/api/vendor/stats');
    expect(statsAfter.body.offlineRevenuePaise).toBe(0);
    expect(statsAfter.body.offlineBillsCount).toBe(0);

    const secondVoid = await vendor.patch(`/api/vendor/bills/${billId}/void`);
    expect(secondVoid.status).toBe(409);
    expect(secondVoid.body.error.code).toBe('ALREADY_VOID');
  });

  it('enforces cross-vendor isolation, role checks, and discount/cash validation', async () => {
    const app = createApp();
    const { agent: vendorA, user: userA } = await registerAgent(
      app,
      'Vendor A',
      'a@pos.local',
      'vendor'
    );
    const { agent: vendorB, user: userB } = await registerAgent(
      app,
      'Vendor B',
      'b@pos.local',
      'vendor'
    );
    const { agent: buyer } = await registerAgent(app, 'Buyer', 'buy@pos.local', 'buyer');

    const storeA = await Store.create({
      ownerId: userA.id,
      name: 'Stall A',
      slug: 'pos-stall-a',
      status: 'approved',
    });
    await Store.create({
      ownerId: userB.id,
      name: 'Stall B',
      slug: 'pos-stall-b',
      status: 'approved',
    });
    const prodA = await Product.create({
      storeId: storeA._id,
      name: 'Vase',
      pricePaise: 25000,
      stock: 5,
      reserved: 0,
      active: true,
    });

    // Buyer denied
    expect((await buyer.get('/api/vendor/bills')).status).toBe(403);

    // Discount > subtotal rejected
    const badDisc = await vendorA.post('/api/vendor/bills').send({
      items: [{ productId: prodA._id.toString(), qty: 1 }],
      paymentMethod: 'cash',
      discountPaise: 30000,
    });
    expect(badDisc.status).toBe(400);
    expect(badDisc.body.error.code).toBe('INVALID_DISCOUNT');

    // Insufficient cash rejected
    const badCash = await vendorA.post('/api/vendor/bills').send({
      items: [{ productId: prodA._id.toString(), qty: 1 }],
      paymentMethod: 'cash',
      amountTenderedPaise: 10000,
    });
    expect(badCash.status).toBe(400);
    expect(badCash.body.error.code).toBe('INSUFFICIENT_CASH');

    // Valid bill created by A
    const created = await vendorA.post('/api/vendor/bills').send({
      items: [{ productId: prodA._id.toString(), qty: 1 }],
      paymentMethod: 'upi',
    });
    const billId = created.body.bill.id;

    // Vendor B cannot read, void, or bill Vendor A's product
    expect((await vendorB.get(`/api/vendor/bills/${billId}`)).status).toBe(404);
    expect((await vendorB.patch(`/api/vendor/bills/${billId}/void`)).status).toBe(404);
    const stealProd = await vendorB.post('/api/vendor/bills').send({
      items: [{ productId: prodA._id.toString(), qty: 1 }],
      paymentMethod: 'cash',
    });
    expect(stealProd.status).toBe(404);
  });
});
