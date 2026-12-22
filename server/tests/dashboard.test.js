import bcrypt from 'bcryptjs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { Store } from '../src/models/store.model.js';
import { Product } from '../src/models/product.model.js';
import { Order } from '../src/models/order.model.js';
import { WebhookEvent } from '../src/models/webhookEvent.model.js';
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

async function createAdminAgent(app) {
  const passwordHash = await bcrypt.hash('adminPass123!', 10);
  await User.create({
    name: 'Admin',
    email: 'admin@kiri.local',
    passwordHash,
    role: 'admin',
  });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({
    email: 'admin@kiri.local',
    password: 'adminPass123!',
  });
  return agent;
}

describe('Dashboards & multi-store isolation (Phase 6)', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret-phase-6';
    process.env.WEBHOOK_SECRET = 'test-webhook-secret-phase-6';
    process.env.PAYMENTS_MODE = 'mock';
    process.env.RESERVATION_MINUTES = '10';
    process.env.NODE_ENV = 'test';
    await startTestDb();
  });

  beforeEach(async () => {
    await Promise.all([Order.init(), Product.init(), Store.init(), WebhookEvent.init()]);
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('isolates vendor stats and shipping in a multi-store order (test #18)', async () => {
    const app = createApp();
    const admin = await createAdminAgent(app);
    const { agent: vendorA, user: userA } = await registerAgent(
      app,
      'Vendor A',
      'a@ex.com',
      'vendor'
    );
    const { agent: vendorB, user: userB } = await registerAgent(
      app,
      'Vendor B',
      'b@ex.com',
      'vendor'
    );
    const { agent: buyer } = await registerAgent(app, 'Buyer', 'buyer@ex.com', 'buyer');

    const storeA = await Store.create({
      ownerId: userA.id,
      name: 'Stall A',
      slug: 'stall-a',
      status: 'approved',
    });
    const storeB = await Store.create({
      ownerId: userB.id,
      name: 'Stall B',
      slug: 'stall-b',
      status: 'approved',
    });

    const prodA = await Product.create({
      storeId: storeA._id,
      name: 'Ceramic Cup',
      pricePaise: 50000,
      stock: 5,
      reserved: 0,
      active: true,
    });
    const prodB = await Product.create({
      storeId: storeB._id,
      name: 'Linen Tote',
      pricePaise: 30000,
      stock: 2,
      reserved: 0,
      active: true,
    });

    // Multi-store checkout: 2x prodA (100000) + 1x prodB (30000) = 130000
    const checkout = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'multi-store-order-1')
      .send({
        items: [
          { productId: prodA._id.toString(), qty: 2 },
          { productId: prodB._id.toString(), qty: 1 },
        ],
      });
    expect(checkout.status).toBe(201);
    const orderId = checkout.body.order.id;

    // Cannot ship unpaid order
    const unpaidShip = await vendorA.patch(`/api/vendor/orders/${orderId}/ship`);
    expect(unpaidShip.status).toBe(409);
    expect(unpaidShip.body.error.code).toBe('ORDER_NOT_PAID');

    // Pay order
    const pay = await buyer.post('/api/mock-gateway/pay').send({ orderId, outcome: 'pay' });
    expect(pay.status).toBe(200);

    // Vendor A sees only Vendor A's item and subtotal
    const ordersA = await vendorA.get('/api/vendor/orders');
    expect(ordersA.status).toBe(200);
    expect(ordersA.body.orders).toHaveLength(1);
    expect(ordersA.body.orders[0].items).toHaveLength(1);
    expect(ordersA.body.orders[0].items[0].name).toBe('Ceramic Cup');
    expect(ordersA.body.orders[0].vendorSubtotalPaise).toBe(100000);

    // Vendor A stats sum only Vendor A's items
    const statsA = await vendorA.get('/api/vendor/stats');
    expect(statsA.status).toBe(200);
    expect(statsA.body.revenuePaise).toBe(100000);
    expect(statsA.body.unitsSold).toBe(2);
    expect(statsA.body.paidOrders).toBe(1);
    expect(statsA.body.lowStockCount).toBe(1); // 5 - 2 = 3 (<=3)
    expect(statsA.body.heldNow).toBe(0);
    expect(statsA.body.dailyOrders).toHaveLength(1);
    expect(statsA.body.revenueByProduct[0].label).toBe('Ceramic Cup');

    // Vendor B stats sum only Vendor B's items
    const statsB = await vendorB.get('/api/vendor/stats');
    expect(statsB.body.revenuePaise).toBe(30000);
    expect(statsB.body.unitsSold).toBe(1);

    // Vendor A ships -> only Vendor A's item changes to shipped
    const shipA = await vendorA.patch(`/api/vendor/orders/${orderId}/ship`);
    expect(shipA.status).toBe(200);
    expect(shipA.body.order.items[0].fulfilment).toBe('shipped');

    const freshOrder = await Order.findById(orderId).lean();
    const itemA = freshOrder.items.find((i) => i.storeId.toString() === storeA._id.toString());
    const itemB = freshOrder.items.find((i) => i.storeId.toString() === storeB._id.toString());
    expect(itemA.fulfilment).toBe('shipped');
    expect(itemB.fulfilment).toBe('pending');

    // Admin stats reflect full platform totals and revenue by store
    const adminStats = await admin.get('/api/admin/stats');
    expect(adminStats.status).toBe(200);
    expect(adminStats.body.revenuePaise).toBe(130000);
    expect(adminStats.body.paidOrders).toBe(1);
    expect(adminStats.body.stores.approved).toBe(2);
    expect(adminStats.body.revenueByStore).toHaveLength(2);
    expect(adminStats.body.revenueByStore[0].label).toBe('Stall A');

    // Non-admin rejected
    expect((await vendorA.get('/api/admin/stats')).status).toBe(403);
    expect((await buyer.get('/api/admin/stats')).status).toBe(403);
  });

  it('returns 404 when a vendor tries to ship an order without their items', async () => {
    const app = createApp();
    const { user: userA } = await registerAgent(app, 'Vendor A', 'va2@ex.com', 'vendor');
    const { agent: vendorB, user: userB } = await registerAgent(
      app,
      'Vendor B',
      'vb2@ex.com',
      'vendor'
    );
    const { agent: buyer } = await registerAgent(app, 'Buyer', 'buy2@ex.com', 'buyer');

    const storeA = await Store.create({
      ownerId: userA.id,
      name: 'Only A',
      slug: 'only-a',
      status: 'approved',
    });
    await Store.create({
      ownerId: userB.id,
      name: 'Only B',
      slug: 'only-b',
      status: 'approved',
    });
    const prodA = await Product.create({
      storeId: storeA._id,
      name: 'Item A',
      pricePaise: 20000,
      stock: 3,
      reserved: 0,
      active: true,
    });

    const checkout = await buyer
      .post('/api/checkout')
      .set('Idempotency-Key', 'only-a-key')
      .send({ items: [{ productId: prodA._id.toString(), qty: 1 }] });
    const orderId = checkout.body.order.id;
    await buyer.post('/api/mock-gateway/pay').send({ orderId, outcome: 'pay' });

    const res = await vendorB.patch(`/api/vendor/orders/${orderId}/ship`);
    expect(res.status).toBe(404);
  });
});
