import bcrypt from 'bcryptjs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/user.model.js';
import { Product } from '../src/models/product.model.js';
import { clearTestDb, startTestDb, stopTestDb } from './setup/testDb.js';

async function registerAndAgent(app, { name, email, role }) {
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
  const res = await agent.post('/api/auth/login').send({
    email: 'admin@kiri.local',
    password: 'adminPass123!',
  });
  expect(res.status).toBe(200);
  return agent;
}

describe('Stores & products (Phase 2)', () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-jwt-secret-phase-2';
    process.env.NODE_ENV = 'test';
    await startTestDb();
  });

  afterEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it('hides pending and suspended stores from public endpoints until approved', async () => {
    const app = createApp();
    const admin = await createAdminAgent(app);
    const { agent: vendor } = await registerAndAgent(app, {
      name: 'Maya Crafts',
      email: 'maya@example.com',
      role: 'vendor',
    });

    const createStore = await vendor.post('/api/vendor/store').send({
      name: 'Maya Ceramics',
      slug: 'maya-ceramics',
      bio: 'Handmade stoneware.',
      avatarUrl: 'https://example.com/maya.png',
    });
    expect(createStore.status).toBe(201);
    expect(createStore.body.store.status).toBe('pending');
    const storeId = createStore.body.store.id;

    const addActive = await vendor.post('/api/vendor/products').send({
      name: 'Speckled Mug',
      pricePaise: 45000,
      stock: 5,
      imageUrl: 'https://example.com/mug.jpg',
    });
    expect(addActive.status).toBe(201);

    await vendor.post('/api/vendor/products').send({
      name: 'Hidden Draft Bowl',
      pricePaise: 80000,
      stock: 2,
      active: false,
    });

    // Pending store must stay hidden
    expect((await request(app).get('/api/stores')).body.stores).toHaveLength(0);
    expect((await request(app).get('/api/stores/maya-ceramics')).status).toBe(404);
    expect((await request(app).get('/api/products')).body.products).toHaveLength(0);

    // Approve store
    const approve = await admin.patch(`/api/admin/stores/${storeId}`).send({ status: 'approved' });
    expect(approve.status).toBe(200);
    expect(approve.body.store.status).toBe('approved');

    // Public endpoints now show store and active product only
    const publicStores = await request(app).get('/api/stores');
    expect(publicStores.body.stores).toHaveLength(1);

    const storefront = await request(app).get('/api/stores/maya-ceramics');
    expect(storefront.status).toBe(200);
    expect(storefront.body.products).toHaveLength(1);
    expect(storefront.body.products[0].name).toBe('Speckled Mug');

    const search = await request(app).get('/api/products?q=speckled&page=1&limit=10');
    expect(search.status).toBe(200);
    expect(search.body.products).toHaveLength(1);
    expect(search.body.products[0].store.slug).toBe('maya-ceramics');
    expect(search.body.pagination.total).toBe(1);

    // Suspend store -> disappears publicly again
    const suspend = await admin.patch(`/api/admin/stores/${storeId}`).send({ status: 'suspended' });
    expect(suspend.status).toBe(200);
    expect((await request(app).get('/api/stores')).body.stores).toHaveLength(0);
    expect((await request(app).get('/api/stores/maya-ceramics')).status).toBe(404);
    expect((await request(app).get('/api/products')).body.products).toHaveLength(0);
  });

  it('prevents duplicate store per vendor and duplicate slug', async () => {
    const app = createApp();
    const { agent: v1 } = await registerAndAgent(app, {
      name: 'Vendor One',
      email: 'v1@example.com',
      role: 'vendor',
    });
    const { agent: v2 } = await registerAndAgent(app, {
      name: 'Vendor Two',
      email: 'v2@example.com',
      role: 'vendor',
    });

    expect(
      (await v1.post('/api/vendor/store').send({ name: 'Loom House', slug: 'loom-house' })).status
    ).toBe(201);

    const secondStore = await v1.post('/api/vendor/store').send({ name: 'Other', slug: 'other' });
    expect(secondStore.status).toBe(409);
    expect(secondStore.body.error.code).toBe('STORE_EXISTS');

    const dupSlug = await v2.post('/api/vendor/store').send({ name: 'Copy', slug: 'loom-house' });
    expect(dupSlug.status).toBe(409);
    expect(dupSlug.body.error.code).toBe('SLUG_TAKEN');
  });

  it('returns 404 when vendor A tries to edit vendor B product and ignores injected storeId', async () => {
    const app = createApp();
    const { agent: vendorA } = await registerAndAgent(app, {
      name: 'Vendor A',
      email: 'va@example.com',
      role: 'vendor',
    });
    const { agent: vendorB } = await registerAndAgent(app, {
      name: 'Vendor B',
      email: 'vb@example.com',
      role: 'vendor',
    });

    const storeA = await vendorA
      .post('/api/vendor/store')
      .send({ name: 'Store A', slug: 'store-a' });
    const storeB = await vendorB
      .post('/api/vendor/store')
      .send({ name: 'Store B', slug: 'store-b' });

    const createdB = await vendorB.post('/api/vendor/products').send({
      name: 'Silk Scarf',
      pricePaise: 120000,
      stock: 4,
      storeId: storeA.body.store.id,
    });
    expect(createdB.status).toBe(201);
    expect(createdB.body.product.storeId).toBe(storeB.body.store.id);

    const crossEdit = await vendorA
      .patch(`/api/vendor/products/${createdB.body.product.id}`)
      .send({ pricePaise: 100 });
    expect(crossEdit.status).toBe(404);

    const unchanged = await Product.findById(createdB.body.product.id).lean();
    expect(unchanged.pricePaise).toBe(120000);
  });

  it('rejects setting stock below reserved with 409 and allows valid restock', async () => {
    const app = createApp();
    const { agent: vendor } = await registerAndAgent(app, {
      name: 'Pottery Stall',
      email: 'pottery@example.com',
      role: 'vendor',
    });

    await vendor.post('/api/vendor/store').send({ name: 'Clay Co', slug: 'clay-co' });
    const created = await vendor.post('/api/vendor/products').send({
      name: 'Tea Cup',
      pricePaise: 25000,
      stock: 5,
    });
    const productId = created.body.product.id;

    await Product.findByIdAndUpdate(productId, { $set: { reserved: 3 } });

    const tooLow = await vendor.patch(`/api/vendor/products/${productId}`).send({ stock: 2 });
    expect(tooLow.status).toBe(409);
    expect(tooLow.body.error.code).toBe('STOCK_BELOW_RESERVED');

    const stillFive = await Product.findById(productId).lean();
    expect(stillFive.stock).toBe(5);

    const valid = await vendor.patch(`/api/vendor/products/${productId}`).send({ stock: 3 });
    expect(valid.status).toBe(200);
    expect(valid.body.product.stock).toBe(3);
    expect(valid.body.product.available).toBe(0);
  });

  it('validates URL schemes, integer paise, and role boundaries', async () => {
    const app = createApp();
    const { agent: buyer } = await registerAndAgent(app, {
      name: 'Buyer',
      email: 'buyer@example.com',
      role: 'buyer',
    });
    const { agent: vendor } = await registerAndAgent(app, {
      name: 'Vendor',
      email: 'vendor@example.com',
      role: 'vendor',
    });

    expect((await buyer.get('/api/vendor/store')).status).toBe(403);
    expect((await buyer.get('/api/admin/stores')).status).toBe(403);
    expect((await vendor.get('/api/admin/stores')).status).toBe(403);

    const badAvatar = await vendor.post('/api/vendor/store').send({
      name: 'Bad URL Store',
      slug: 'bad-url-store',
      avatarUrl: 'javascript:alert(1)',
    });
    expect(badAvatar.status).toBe(400);

    const badRelativeAvatar = await vendor.post('/api/vendor/store').send({
      name: 'Bad Rel Store',
      slug: 'bad-rel-store',
      avatarUrl: '/avatars/evil.svg',
    });
    expect(badRelativeAvatar.status).toBe(400);

    await vendor.post('/api/vendor/store').send({
      name: 'Good Store',
      slug: 'good-store',
      avatarUrl: '/avatars/avatar-12.svg',
    });

    const badBanner = await vendor.patch('/api/vendor/store').send({
      bannerUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    });
    expect(badBanner.status).toBe(400);

    const savedBanners = await vendor.patch('/api/vendor/store').send({
      bannerUrl: 'https://example.com/bg-banner.jpg',
      adBannerUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    });
    expect(savedBanners.status).toBe(200);
    expect(savedBanners.body.store.bannerUrl).toBe('https://example.com/bg-banner.jpg');
    expect(savedBanners.body.store.adBannerUrl).toBe('data:image/jpeg;base64,/9j/4AAQSkZJRg==');

    const badPrice = await vendor.post('/api/vendor/products').send({
      name: 'Float Price Item',
      pricePaise: 99.5,
      stock: 1,
    });
    expect(badPrice.status).toBe(400);

    const badSvgDataUrl = await vendor.post('/api/vendor/products').send({
      name: 'Bad SVG',
      pricePaise: 1000,
      stock: 1,
      imageUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    });
    expect(badSvgDataUrl.status).toBe(400);

    const validUpload = await vendor.post('/api/vendor/products').send({
      name: 'Uploaded Photo Item',
      pricePaise: 15000,
      stock: 2,
      imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    });
    expect(validUpload.status).toBe(201);

    await Product.findByIdAndUpdate(validUpload.body.product.id, { $set: { reserved: 1 } });
    const blockedDel = await vendor.delete(`/api/vendor/products/${validUpload.body.product.id}`);
    expect(blockedDel.status).toBe(409);
    expect(blockedDel.body.error.code).toBe('PRODUCT_RESERVED');

    await Product.findByIdAndUpdate(validUpload.body.product.id, { $set: { reserved: 0 } });
    const okDel = await vendor.delete(`/api/vendor/products/${validUpload.body.product.id}`);
    expect(okDel.status).toBe(200);
    expect(await Product.findById(validUpload.body.product.id)).toBeNull();
  });
});
