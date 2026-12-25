import bcrypt from 'bcryptjs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { Store } from '../src/models/store.model.js';
import { Product } from '../src/models/product.model.js';
import { Order } from '../src/models/order.model.js';
import { clearTestDb, startTestDb, stopTestDb } from './setup/testDb.js';

async function createAdminAgent(app) {
  const passwordHash = await bcrypt.hash('adminPass123!', 10);
  const admin = await User.create({
    name: 'Admin',
    email: 'admin@kiri.local',
    passwordHash,
    role: 'admin',
  });
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({
    email: 'admin@kiri.local',
    password: 'adminPass123!',
  });
  expect(res.status).toBe(200);
  return { agent, admin };
}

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

describe('Admin moderation: delete users & products', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret-admin-mod';
    process.env.EMAIL_MODE = 'mock';
    process.env.NODE_ENV = 'test';
    await startTestDb();
  });

  beforeEach(async () => {
    await Promise.all([User.init(), Store.init(), Product.init(), Order.init()]);
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('lists and deletes unreserved products, blocking reserved ones', async () => {
    const app = createApp();
    const { agent: admin } = await createAdminAgent(app);
    const { user: vendor } = await registerAgent(app, 'Vendor', 'vp@ex.com', 'vendor');
    const store = await Store.create({
      ownerId: vendor.id,
      name: 'Mod Store',
      slug: 'mod-store',
      status: 'approved',
    });
    const freeProd = await Product.create({
      storeId: store._id,
      name: 'Free Item',
      pricePaise: 10000,
      stock: 5,
      reserved: 0,
      active: true,
    });
    const reservedProd = await Product.create({
      storeId: store._id,
      name: 'Held Item',
      pricePaise: 20000,
      stock: 5,
      reserved: 1,
      active: true,
    });

    const list = await admin.get('/api/admin/products');
    expect(list.status).toBe(200);
    expect(list.body.products).toHaveLength(2);

    const blocked = await admin.delete(`/api/admin/products/${reservedProd._id}`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('PRODUCT_RESERVED');

    const ok = await admin.delete(`/api/admin/products/${freeProd._id}`);
    expect(ok.status).toBe(200);
    expect(await Product.findById(freeProd._id)).toBeNull();
  });

  it('deletes buyers and vendors cleanly while protecting admins and active reservations', async () => {
    const app = createApp();
    const { agent: admin, admin: adminDoc } = await createAdminAgent(app);
    const { user: buyer } = await registerAgent(app, 'Buyer', 'delb@ex.com', 'buyer');
    const { user: vendor } = await registerAgent(app, 'Vendor', 'delv@ex.com', 'vendor');
    const store = await Store.create({
      ownerId: vendor.id,
      name: 'Del Store',
      slug: 'del-store',
      status: 'approved',
    });
    const prod = await Product.create({
      storeId: store._id,
      name: 'Del Prod',
      pricePaise: 15000,
      stock: 3,
      reserved: 0,
      active: true,
    });

    // Cannot delete self
    const selfDel = await admin.delete(`/api/admin/users/${adminDoc._id}`);
    expect(selfDel.status).toBe(409);
    expect(selfDel.body.error.code).toBe('CANNOT_DELETE_SELF');

    // Non-admin blocked
    const { agent: otherBuyer } = await registerAgent(app, 'Other', 'ob@ex.com', 'buyer');
    expect((await otherBuyer.delete(`/api/admin/users/${buyer.id}`)).status).toBe(403);

    // Delete buyer
    expect((await admin.delete(`/api/admin/users/${buyer.id}`)).status).toBe(200);
    expect(await User.findById(buyer.id)).toBeNull();

    // Delete vendor cascades store + products
    expect((await admin.delete(`/api/admin/users/${vendor.id}`)).status).toBe(200);
    expect(await User.findById(vendor.id)).toBeNull();
    expect(await Store.findById(store._id)).toBeNull();
    expect(await Product.findById(prod._id)).toBeNull();
  });

  it('hides/shows products and marks refund_required orders as refunded', async () => {
    const app = createApp();
    const { agent: admin } = await createAdminAgent(app);
    const { user: buyer } = await registerAgent(app, 'Buyer', 'refb@ex.com', 'buyer');
    const { user: vendor } = await registerAgent(app, 'Vendor', 'refv@ex.com', 'vendor');
    const store = await Store.create({
      ownerId: vendor.id,
      name: 'Ref Store',
      slug: 'ref-store',
      status: 'approved',
    });
    const prod = await Product.create({
      storeId: store._id,
      name: 'Ref Item',
      pricePaise: 25000,
      stock: 4,
      reserved: 0,
      active: true,
    });

    const hidden = await admin.patch(`/api/admin/products/${prod._id}`).send({ active: false });
    expect(hidden.status).toBe(200);
    expect(hidden.body.product.active).toBe(false);

    const paidOrder = await Order.create({
      buyerId: buyer.id,
      items: [
        {
          productId: prod._id,
          storeId: store._id,
          name: 'Ref Item',
          pricePaise: 25000,
          qty: 1,
          fulfilment: 'pending',
        },
      ],
      totalPaise: 25000,
      status: 'paid',
      expiresAt: new Date(Date.now() + 600_000),
      idempotencyKey: 'adm-paid-key',
      requestHash: 'h1',
    });
    const refOrder = await Order.create({
      buyerId: buyer.id,
      items: [
        {
          productId: prod._id,
          storeId: store._id,
          name: 'Ref Item',
          pricePaise: 25000,
          qty: 1,
          fulfilment: 'pending',
        },
      ],
      totalPaise: 25000,
      status: 'refund_required',
      expiresAt: new Date(Date.now() - 60_000),
      idempotencyKey: 'adm-ref-key',
      requestHash: 'h2',
    });

    const list = await admin.get('/api/admin/orders');
    expect(list.status).toBe(200);
    expect(list.body.orders).toHaveLength(2);

    const badRefund = await admin.patch(`/api/admin/orders/${paidOrder._id}/refund`);
    expect(badRefund.status).toBe(409);
    expect(badRefund.body.error.code).toBe('ORDER_NOT_REFUNDABLE');

    const okRefund = await admin.patch(`/api/admin/orders/${refOrder._id}/refund`);
    expect(okRefund.status).toBe(200);
    expect(okRefund.body.order.status).toBe('refunded');
  });
});
