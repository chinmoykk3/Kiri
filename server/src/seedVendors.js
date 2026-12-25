import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { Product } from './models/product.model.js';
import { Store } from './models/store.model.js';
import { User } from './models/user.model.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PHOTOS_PATH = path.join(__dirname, 'data', 'seedPhotos.json');
const BCRYPT_ROUNDS = 10;

const PHOTO_THEME_KEYS = [
  'shop-3-loom-clay',
  'shop-4-brass-timber',
  'shop-5-solis-textiles',
  'shop-6-ember-roasters',
];

const VENDOR_SPECS = [
  {
    userName: 'Shop 3',
    email: 'shop3@kiri.local',
    password: 'Shop3Pass!2026',
    storeName: 'Shop 3 — Loom & Clay',
    slug: 'shop-3-loom-clay',
    bio: 'Wheel-thrown stoneware and earthy ceramics for slow mornings.',
    avatarUrl: '/avatars/avatar-03.svg',
    bannerTheme: 'shop-3-loom-clay',
    products: [
      {
        name: 'Speckled Stoneware Mug',
        photoTheme: 'shop-3-loom-clay',
        pricePaise: 54900,
        stock: 14,
      },
      {
        name: 'Hand-Thrown Ramen Bowl',
        photoTheme: 'shop-3-loom-clay',
        pricePaise: 74900,
        stock: 11,
      },
    ],
  },
  {
    userName: 'Shop 4',
    email: 'shop4@kiri.local',
    password: 'Shop4Pass!2026',
    storeName: 'Shop 4 — Brass & Timber',
    slug: 'shop-4-brass-timber',
    bio: 'Warm walnut lighting and solid brass objects for focused desks.',
    avatarUrl: '/avatars/avatar-04.svg',
    bannerTheme: 'shop-4-brass-timber',
    products: [
      {
        name: 'Walnut Desk Lamp',
        photoTheme: 'shop-4-brass-timber',
        pricePaise: 149900,
        stock: 5,
      },
      {
        name: 'Brushed Brass Bookends',
        photoTheme: 'shop-4-brass-timber',
        pricePaise: 119900,
        stock: 7,
      },
    ],
  },
  {
    userName: 'Shop 5',
    email: 'shop5@kiri.local',
    password: 'Shop5Pass!2026',
    storeName: 'Shop 5 — Solis Textiles',
    slug: 'shop-5-solis-textiles',
    bio: 'Small-batch handloom linens woven in indigo, ivory, and sun-washed cotton.',
    avatarUrl: '/avatars/avatar-05.svg',
    bannerTheme: 'shop-5-solis-textiles',
    products: [
      {
        name: 'Indigo Linen Tote',
        photoTheme: 'shop-5-solis-textiles',
        pricePaise: 79900,
        stock: 15,
      },
    ],
  },
  {
    userName: 'Shop 6',
    email: 'shop6@kiri.local',
    password: 'Shop6Pass!2026',
    storeName: 'Shop 6 — Ember Roasters',
    slug: 'shop-6-ember-roasters',
    bio: 'Small-batch pour-over gear and single-origin rituals.',
    avatarUrl: '/avatars/avatar-06.svg',
    bannerTheme: 'shop-6-ember-roasters',
    products: [
      {
        name: 'Single-Origin Pour Over',
        photoTheme: 'shop-6-ember-roasters',
        pricePaise: 59900,
        stock: 16,
      },
    ],
  },
  {
    userName: 'Shop 7',
    email: 'shop7@kiri.local',
    password: 'Shop7Pass!2026',
    storeName: 'Shop 7 — Terracotta Roots',
    slug: 'shop-7-terracotta-roots',
    bio: 'Breathable clay planters and garden vessels shaped by hand in Bengaluru.',
    avatarUrl: '/avatars/avatar-07.svg',
    bannerTheme: 'shop-3-loom-clay',
    products: [
      {
        name: 'Matte Terracotta Planter',
        photoTheme: 'shop-3-loom-clay',
        pricePaise: 89900,
        stock: 9,
      },
    ],
  },
  {
    userName: 'Shop 8',
    email: 'shop8@kiri.local',
    password: 'Shop8Pass!2026',
    storeName: 'Shop 8 — Kanso Objects',
    slug: 'shop-8-kanso-objects',
    bio: 'Quiet sculptural vases and raw glaze studies inspired by wabi-sabi forms.',
    avatarUrl: '/avatars/avatar-08.svg',
    bannerTheme: 'shop-3-loom-clay',
    products: [
      {
        name: 'Fluted Ceramic Vase',
        photoTheme: 'shop-3-loom-clay',
        pricePaise: 129900,
        stock: 6,
      },
    ],
  },
  {
    userName: 'Shop 9',
    email: 'shop9@kiri.local',
    password: 'Shop9Pass!2026',
    storeName: 'Shop 9 — Kiln & Sip',
    slug: 'shop-9-kiln-sip',
    bio: 'Small-batch demitasse cups and tactile tasting sets fired at cone ten.',
    avatarUrl: '/avatars/avatar-09.svg',
    bannerTheme: 'shop-3-loom-clay',
    products: [
      {
        name: 'Espresso Cup Set',
        photoTheme: 'shop-3-loom-clay',
        pricePaise: 109900,
        stock: 8,
      },
    ],
  },
  {
    userName: 'Shop 10',
    email: 'shop10@kiri.local',
    password: 'Shop10Pass!2026',
    storeName: 'Shop 10 — Teak & Grain',
    slug: 'shop-10-teak-grain',
    bio: 'Oiled hardwood desk trays and everyday carry organizers milled in Kochi.',
    avatarUrl: '/avatars/avatar-10.svg',
    bannerTheme: 'shop-4-brass-timber',
    products: [
      {
        name: 'Oak Valet Tray',
        photoTheme: 'shop-4-brass-timber',
        pricePaise: 64900,
        stock: 12,
      },
    ],
  },
  {
    userName: 'Shop 11',
    email: 'shop11@kiri.local',
    password: 'Shop11Pass!2026',
    storeName: 'Shop 11 — Quiet Hour Studio',
    slug: 'shop-11-quiet-hour-studio',
    bio: 'Silent-sweep wall clocks and uncluttered timepieces for calm interiors.',
    avatarUrl: '/avatars/avatar-11.svg',
    bannerTheme: 'shop-4-brass-timber',
    products: [
      {
        name: 'Minimal Wall Clock',
        photoTheme: 'shop-4-brass-timber',
        pricePaise: 139900,
        stock: 6,
      },
    ],
  },
  {
    userName: 'Shop 12',
    email: 'shop12@kiri.local',
    password: 'Shop12Pass!2026',
    storeName: 'Shop 12 — Copper & Smoke',
    slug: 'shop-12-copper-smoke',
    bio: 'Spun copper burners and ritual desk hardware crafted in Pune.',
    avatarUrl: '/avatars/avatar-12.svg',
    bannerTheme: 'shop-4-brass-timber',
    products: [
      {
        name: 'Copper Incense Holder',
        photoTheme: 'shop-4-brass-timber',
        pricePaise: 44900,
        stock: 16,
      },
    ],
  },
  {
    userName: 'Shop 13',
    email: 'shop13@kiri.local',
    password: 'Shop13Pass!2026',
    storeName: 'Shop 13 — Cotton Weave Co.',
    slug: 'shop-13-cotton-weave-co',
    bio: 'Lofty unbleached cotton throws loomed by artisan cooperatives in Karur.',
    avatarUrl: '/avatars/avatar-13.svg',
    bannerTheme: 'shop-5-solis-textiles',
    products: [
      {
        name: 'Woven Cotton Throw',
        photoTheme: 'shop-5-solis-textiles',
        pricePaise: 149900,
        stock: 6,
      },
    ],
  },
  {
    userName: 'Shop 14',
    email: 'shop14@kiri.local',
    password: 'Shop14Pass!2026',
    storeName: 'Shop 14 — Jaipur Block Press',
    slug: 'shop-14-jaipur-block-press',
    bio: 'Natural-dyed cushion covers stamped with carved sheesham wood blocks.',
    avatarUrl: '/avatars/avatar-14.svg',
    bannerTheme: 'shop-5-solis-textiles',
    products: [
      {
        name: 'Block-Print Cushion Cover',
        photoTheme: 'shop-5-solis-textiles',
        pricePaise: 49900,
        stock: 18,
      },
    ],
  },
  {
    userName: 'Shop 15',
    email: 'shop15@kiri.local',
    password: 'Shop15Pass!2026',
    storeName: 'Shop 15 — Kora Table Goods',
    slug: 'shop-15-kora-table-goods',
    bio: 'Textured handloom table linens and raw-edge runners woven for gatherings.',
    avatarUrl: '/avatars/avatar-15.svg',
    bannerTheme: 'shop-5-solis-textiles',
    products: [
      {
        name: 'Handloom Table Runner',
        photoTheme: 'shop-5-solis-textiles',
        pricePaise: 94900,
        stock: 8,
      },
    ],
  },
  {
    userName: 'Shop 16',
    email: 'shop16@kiri.local',
    password: 'Shop16Pass!2026',
    storeName: 'Shop 16 — Linen & Salt',
    slug: 'shop-16-linen-salt',
    bio: 'Airy honeycomb bath towels and soft organic linens for daily rituals.',
    avatarUrl: '/avatars/avatar-16.svg',
    bannerTheme: 'shop-5-solis-textiles',
    products: [
      {
        name: 'Organic Waffle Towel',
        photoTheme: 'shop-5-solis-textiles',
        pricePaise: 69900,
        stock: 13,
      },
    ],
  },
  {
    userName: 'Shop 17',
    email: 'shop17@kiri.local',
    password: 'Shop17Pass!2026',
    storeName: 'Shop 17 — Malabar Brew Lab',
    slug: 'shop-17-malabar-brew-lab',
    bio: 'Borosilicate cold brew glassware and slow-steep gear for warm afternoons.',
    avatarUrl: '/avatars/avatar-17.svg',
    bannerTheme: 'shop-6-ember-roasters',
    products: [
      {
        name: 'Cold Brew Carafe',
        photoTheme: 'shop-6-ember-roasters',
        pricePaise: 114900,
        stock: 7,
      },
    ],
  },
  {
    userName: 'Shop 18',
    email: 'shop18@kiri.local',
    password: 'Shop18Pass!2026',
    storeName: 'Shop 18 — Hearth & Iron',
    slug: 'shop-18-hearth-iron',
    bio: 'Heirloom cast iron kettles and stovetop essentials built to last decades.',
    avatarUrl: '/avatars/avatar-18.svg',
    bannerTheme: 'shop-6-ember-roasters',
    products: [
      {
        name: 'Cast Iron Kettle',
        photoTheme: 'shop-6-ember-roasters',
        pricePaise: 144900,
        stock: 4,
      },
    ],
  },
  {
    userName: 'Shop 19',
    email: 'shop19@kiri.local',
    password: 'Shop19Pass!2026',
    storeName: 'Shop 19 — Grain & Scoop',
    slug: 'shop-19-grain-scoop',
    bio: 'Hand-carved walnut coffee measures and small kitchen tools from Dehradun.',
    avatarUrl: '/avatars/avatar-19.svg',
    bannerTheme: 'shop-6-ember-roasters',
    products: [
      {
        name: 'Walnut Coffee Scoop',
        photoTheme: 'shop-6-ember-roasters',
        pricePaise: 34900,
        stock: 18,
      },
    ],
  },
  {
    userName: 'Shop 20',
    email: 'shop20@kiri.local',
    password: 'Shop20Pass!2026',
    storeName: 'Shop 20 — Uji Tea House',
    slug: 'shop-20-uji-tea-house',
    bio: 'Curated bamboo whisk sets and ceremonial matcha tools for mindful breaks.',
    avatarUrl: '/avatars/avatar-20.svg',
    bannerTheme: 'shop-6-ember-roasters',
    products: [
      {
        name: 'Matcha Whisk Kit',
        photoTheme: 'shop-6-ember-roasters',
        pricePaise: 124900,
        stock: 9,
      },
    ],
  },
];

function assertValidHttpsUrl(value, label) {
  if (typeof value !== 'string' || !value.trim().startsWith('https://')) {
    throw new Error(`Invalid HTTPS URL for ${label}.`);
  }
  return value.trim();
}

async function loadValidatedPhotoManifest() {
  const raw = await readFile(PHOTOS_PATH, 'utf8');
  const manifest = JSON.parse(raw);

  if (!manifest || typeof manifest !== 'object' || !manifest.shops) {
    throw new Error(`Invalid photo manifest at ${PHOTOS_PATH}: missing "shops" object.`);
  }

  const seenManifestUrls = new Set();
  const registerManifestUrl = (url, label) => {
    const clean = assertValidHttpsUrl(url, label);
    if (seenManifestUrls.has(clean)) {
      throw new Error(`Duplicate photo URL detected in manifest for ${label}: ${clean}`);
    }
    seenManifestUrls.add(clean);
    return clean;
  };

  const themes = new Map();
  for (const themeKey of PHOTO_THEME_KEYS) {
    const entry = manifest.shops[themeKey];
    if (!entry || typeof entry !== 'object') {
      throw new Error(`Missing photo manifest entry for theme "${themeKey}".`);
    }

    const bannerUrl = registerManifestUrl(entry.bannerUrl, `${themeKey}.bannerUrl`);
    const adBannerUrl = registerManifestUrl(entry.adBannerUrl, `${themeKey}.adBannerUrl`);

    if (!Array.isArray(entry.products)) {
      throw new Error(`Missing products array for theme "${themeKey}" in photo manifest.`);
    }

    const productImages = new Map();
    for (const item of entry.products) {
      if (item && typeof item.name === 'string') {
        const cleanUrl = registerManifestUrl(item.imageUrl, `${themeKey}.products["${item.name}"]`);
        productImages.set(item.name.trim(), cleanUrl);
      }
    }

    themes.set(themeKey, { bannerUrl, adBannerUrl, productImages });
  }

  const usedProductUrls = new Set();
  const resolvedVendors = VENDOR_SPECS.map((spec) => {
    const bannerTheme = themes.get(spec.bannerTheme);
    if (!bannerTheme) {
      throw new Error(`Unknown banner theme "${spec.bannerTheme}" for ${spec.slug}.`);
    }

    const products = spec.products.map((productSpec) => {
      const theme = themes.get(productSpec.photoTheme);
      const imageUrl = theme?.productImages.get(productSpec.name);
      if (!imageUrl) {
        throw new Error(
          `Missing product image for "${productSpec.name}" in theme "${productSpec.photoTheme}".`
        );
      }
      if (usedProductUrls.has(imageUrl)) {
        throw new Error(`Duplicate product image URL assigned to "${productSpec.name}".`);
      }
      usedProductUrls.add(imageUrl);
      return { ...productSpec, imageUrl };
    });

    return {
      ...spec,
      bannerUrl: bannerTheme.bannerUrl,
      adBannerUrl: bannerTheme.adBannerUrl,
      products,
    };
  });

  if (usedProductUrls.size !== 20) {
    throw new Error(`Expected 20 unique product image URLs, got ${usedProductUrls.size}.`);
  }

  return resolvedVendors;
}

async function upsertUser(spec, stats) {
  const email = spec.email.trim().toLowerCase();
  const existing = await User.findOne({ email }).select('+passwordHash');

  if (!existing) {
    const passwordHash = await bcrypt.hash(spec.password, BCRYPT_ROUNDS);
    const created = await User.create({
      name: spec.userName,
      email,
      passwordHash,
      role: 'vendor',
      emailVerified: true,
    });
    stats.usersCreated += 1;
    return created;
  }

  let changed = false;
  if (existing.name !== spec.userName) {
    existing.name = spec.userName;
    changed = true;
  }
  if (existing.role !== 'vendor') {
    existing.role = 'vendor';
    changed = true;
  }
  if (existing.emailVerified !== true) {
    existing.emailVerified = true;
    changed = true;
  }

  const passwordMatches = existing.passwordHash
    ? await bcrypt.compare(spec.password, existing.passwordHash)
    : false;
  if (!passwordMatches) {
    existing.passwordHash = await bcrypt.hash(spec.password, BCRYPT_ROUNDS);
    changed = true;
  }

  if (changed) {
    await existing.save();
    stats.usersUpdated += 1;
  } else {
    stats.usersUnchanged += 1;
  }

  return existing;
}

async function upsertStore(spec, ownerId, stats) {
  const existingBySlug = await Store.findOne({ slug: spec.slug });
  const existingByOwner = await Store.findOne({ ownerId });

  if (existingByOwner && (!existingBySlug || !existingByOwner._id.equals(existingBySlug._id))) {
    throw new Error(
      `User "${spec.email}" already owns a different store ("${existingByOwner.slug}"). Refusing to overwrite.`
    );
  }

  if (!existingBySlug) {
    const created = await Store.create({
      ownerId,
      name: spec.storeName,
      slug: spec.slug,
      bio: spec.bio,
      avatarUrl: spec.avatarUrl,
      bannerUrl: spec.bannerUrl,
      adBannerUrl: spec.adBannerUrl,
      status: 'approved',
    });
    stats.storesCreated += 1;
    return created;
  }

  const updates = {
    ownerId,
    name: spec.storeName,
    bio: spec.bio,
    avatarUrl: spec.avatarUrl,
    bannerUrl: spec.bannerUrl,
    adBannerUrl: spec.adBannerUrl,
    status: 'approved',
  };

  let changed = false;
  for (const [key, value] of Object.entries(updates)) {
    const current = existingBySlug[key];
    const isSame = key === 'ownerId' && current ? current.equals(value) : current === value;
    if (!isSame) {
      existingBySlug[key] = value;
      changed = true;
    }
  }

  if (changed) {
    await existingBySlug.save();
    stats.storesUpdated += 1;
  } else {
    stats.storesUnchanged += 1;
  }

  return existingBySlug;
}

async function upsertProduct(storeId, productSpec, stats) {
  const existing = await Product.findOne({ storeId, name: productSpec.name });

  if (!existing) {
    await Product.create({
      storeId,
      name: productSpec.name,
      pricePaise: productSpec.pricePaise,
      stock: productSpec.stock,
      reserved: 0,
      imageUrl: productSpec.imageUrl,
      active: true,
    });
    stats.productsCreated += 1;
    return;
  }

  const updates = {
    pricePaise: productSpec.pricePaise,
    stock: productSpec.stock,
    imageUrl: productSpec.imageUrl,
    active: true,
  };

  let changed = false;
  for (const [key, value] of Object.entries(updates)) {
    if (existing[key] !== value) {
      existing[key] = value;
      changed = true;
    }
  }

  if (changed) {
    await existing.save();
    stats.productsUpdated += 1;
  } else {
    stats.productsUnchanged += 1;
  }
}

async function seedVendors() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI must be set to run the vendor seed script.');
  }

  const resolvedVendors = await loadValidatedPhotoManifest();
  await connectDB(uri);

  const stats = {
    usersCreated: 0,
    usersUpdated: 0,
    usersUnchanged: 0,
    storesCreated: 0,
    storesUpdated: 0,
    storesUnchanged: 0,
    productsCreated: 0,
    productsUpdated: 0,
    productsUnchanged: 0,
  };

  for (const spec of resolvedVendors) {
    const user = await upsertUser(spec, stats);
    const store = await upsertStore(spec, user._id, stats);

    for (const productSpec of spec.products) {
      await upsertProduct(store._id, productSpec, stats);
    }
  }

  console.log('[seed:vendors] Summary:');
  console.log(
    `  Users    — created: ${stats.usersCreated}, updated: ${stats.usersUpdated}, unchanged: ${stats.usersUnchanged}`
  );
  console.log(
    `  Stores   — created: ${stats.storesCreated}, updated: ${stats.storesUpdated}, unchanged: ${stats.storesUnchanged}`
  );
  console.log(
    `  Products — created: ${stats.productsCreated}, updated: ${stats.productsUpdated}, unchanged: ${stats.productsUnchanged}`
  );

  console.log('[seed:vendors] Vendor login credentials (Shop 3–20):');
  for (const spec of resolvedVendors) {
    console.log(
      `  - ${spec.storeName} (${spec.slug}, ${spec.products.length} product${spec.products.length === 1 ? '' : 's'}): ${spec.email} / ${spec.password}`
    );
  }
}

seedVendors()
  .catch((err) => {
    console.error('[seed:vendors] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
