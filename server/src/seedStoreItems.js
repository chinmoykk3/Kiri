import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { Store } from './models/store.model.js';
import { Product } from './models/product.model.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TARGET_PER_STORE = 30;

const photoManifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'data', 'seedPhotos.json'), 'utf8')
);

const THEME_PHOTOS = {
  ceramics: photoManifest.shops['shop-3-loom-clay'].products.map((p) => p.imageUrl),
  desk: photoManifest.shops['shop-4-brass-timber'].products.map((p) => p.imageUrl),
  textiles: photoManifest.shops['shop-5-solis-textiles'].products.map((p) => p.imageUrl),
  coffee: photoManifest.shops['shop-6-ember-roasters'].products.map((p) => p.imageUrl),
};

const ALL_VERIFIED_PHOTOS = [
  ...THEME_PHOTOS.ceramics,
  ...THEME_PHOTOS.desk,
  ...THEME_PHOTOS.textiles,
  ...THEME_PHOTOS.coffee,
];

const CATALOGS = {
  electronics: {
    photos: THEME_PHOTOS.desk,
    baseNames: [
      'USB-C Braided Cable',
      'GaN 65W Wall Charger',
      'Wireless Charging Pad',
      'Compact Mechanical Keyboard',
      'Ergonomic Wireless Mouse',
      'Aluminum Laptop Stand',
      'Noise-Isolating Earbuds',
      'Bluetooth Desk Speaker',
      '4-Port USB-C Hub',
      'LED Monitor Light Bar',
      'Portable SSD Enclosure',
      'Smart Plug Mini',
      'Magnetic Phone Mount',
      'Webcam Privacy Shutter',
      'Studio Condenser Mic',
      'Power Bank 20000mAh',
      'Surge Protector Strip',
      'HDMI 2.1 Cable',
      'Desktop Cable Tray',
      'Headphone Desk Hook',
      'Dual-Band Wi-Fi Adapter',
      'Smart LED Bulb Pack',
      'Digital Desk Hygrometer',
      'Ring Light Clip',
      'Screen Cleaning Kit',
      'MicroSD Card Reader',
      'Laptop Sleeve 14-inch',
      'Foldable Tablet Stand',
      'Precision Screwdriver Set',
      'AA Rechargeable Pack',
      'USB Desk Fan',
      'Travel Adapter Universal',
      'Smart Dimmer Switch',
      'Ethernet Patch Cable',
    ],
  },
  clothing: {
    photos: THEME_PHOTOS.textiles,
    baseNames: [
      'Relaxed Cotton Tee',
      'Heavyweight Hoodie',
      'Selvedge Straight Jeans',
      'Linen Resort Shirt',
      'Ribbed Crew Socks',
      'Canvas Utility Jacket',
      'Merino Knit Beanie',
      'Poplin Overshirt',
      'Tailored Chino Shorts',
      'Brushed Flannel Shirt',
      'Organic Cotton Tank',
      'Pleated Lounge Trousers',
      'Pique Polo Shirt',
      'Denim Chore Coat',
      'Quarter-Zip Pullover',
      'Waffle Knit Longsleeve',
      'Drawstring Cargo Pants',
      'Washed Dad Cap',
      'Lightweight Windbreaker',
      'Loopback Sweatshirt',
      'Chambray Work Shirt',
      'Knit Cardigan',
      'Cotton Twill Cap',
      'Striped Breton Tee',
      'Easy Fit Joggers',
      'Fleece Vest',
      'Satin Camp Collar Shirt',
      'Everyday Tote Bag',
      'Leather Belt',
      'Canvas Weekender',
      'Knit Polo',
      'Heavy Cotton Overshirt',
      'Classic Trench Coat',
      'Cotton Bucket Hat',
    ],
  },
  ceramics: {
    photos: THEME_PHOTOS.ceramics,
    baseNames: [
      'Speckled Stoneware Mug',
      'Matte Terracotta Planter',
      'Hand-Thrown Ramen Bowl',
      'Fluted Ceramic Vase',
      'Espresso Cup Set',
      'Ash Glaze Dinner Plate',
      'Pinch Salt Cellar',
      'Tall Pouring Pitcher',
      'Low Pasta Bowl',
      'Incense Ceramic Dish',
      'Tea Tumbler Duo',
      'Oval Serving Platter',
      'Matcha Chawan Bowl',
      'Raw Clay Spoon Rest',
      'Mini Bud Vase Trio',
      'Ripple Cereal Bowl',
      'Kiln Butter Dish',
      'Carved Sugar Jar',
      'Handleless Latte Cup',
      'Wide Fruit Bowl',
      'Flared Soup Mug',
      'Nordic Tea Pot',
      'Stacked Mixing Bowls',
      'Glazed Soap Dispenser',
      'Ringed Candle Holder',
      'Wheel-Thrown Tumbler',
      'Dessert Plate Set',
      'Clay Toothbrush Cup',
      'Speckled Carafe',
      'Shallow Dipping Dish',
      'Matte Creamer Jug',
      'Artisan Coaster Set',
      'Tall Cylinder Vase',
      'Ceramic Berry Basket',
    ],
  },
  desk: {
    photos: THEME_PHOTOS.desk,
    baseNames: [
      'Walnut Desk Lamp',
      'Brushed Brass Bookends',
      'Oak Valet Tray',
      'Minimal Wall Clock',
      'Copper Incense Holder',
      'Teak Pen Cup',
      'Brass Paperweight',
      'Walnut Monitor Riser',
      'Leather Desk Mat',
      'Solid Brass Ruler',
      'Ash Business Card Holder',
      'Magnetic Memo Board',
      'Slotted Letter Rack',
      'Steel Book Stand',
      'Cork Desk Coasters',
      'Copper Desk Bell',
      'Matte Black Stapler',
      'Walnut Phone Dock',
      'Smoked Glass Carafe',
      'Brass Bookmark Set',
      'Wooden Perpetual Calendar',
      'Minimalist Magazine Rack',
      'Teak Sticky Note Box',
      'Amber Table Lamp',
      'Brushed Steel Scissors',
      'Refillable Fountain Pen',
      'Linen Hardcover Notebook',
      'Oak Headphone Stand',
      'Copper Tape Dispenser',
      'Geometric Key Hook',
      'Brass Magnifying Glass',
      'Solid Wood Cable Clip',
      'Drafting Compass Set',
      'Fluted Glass Pen Pot',
    ],
  },
  textiles: {
    photos: THEME_PHOTOS.textiles,
    baseNames: [
      'Indigo Linen Tote',
      'Woven Cotton Throw',
      'Block-Print Cushion Cover',
      'Handloom Table Runner',
      'Organic Waffle Towel',
      'Khadi Napkin Set',
      'Raw Silk Scarf',
      'Striped Tea Towel',
      'Quilted Bedspread',
      'Muslin Baby Blanket',
      'Natural Dyed Bandana',
      'Jute Market Bag',
      'Herringbone Runner',
      'Linen Bread Bag',
      'Printed Placemat Set',
      'Terry Bath Sheet',
      'Canvas Apron',
      'Handwoven Floor Mat',
      'Chambray Pillowcase Pair',
      'Soft Gauze Throw',
      'Embroidered Cushion',
      'Cotton Laundry Sack',
      'Block-Print Pareo',
      'Woven Storage Basket',
      'Natural Linen Curtain',
      'Loomed Dishcloth Pack',
      'Tie-Dye Stole',
      'Hand-Stitched Pot Holder',
      'Brushed Cotton Duvet',
      'Organic Produce Bags',
      'Fringed Sofa Blanket',
      'Cotton Drawstring Pouch',
      'Indigo Kitchen Towel',
      'Weave Lumbar Pillow',
    ],
  },
  coffee: {
    photos: THEME_PHOTOS.coffee,
    baseNames: [
      'Single-Origin Pour Over',
      'Cold Brew Carafe',
      'Cast Iron Kettle',
      'Walnut Coffee Scoop',
      'Matcha Whisk Kit',
      'Gooseneck Kettle',
      'Manual Burr Grinder',
      'Ceramic Dripper V60',
      'Borosilicate Server',
      'Paper Filter Pack',
      'Espresso Tamping Mat',
      'Stainless Milk Pitcher',
      'Digital Brew Scale',
      'French Press Glass',
      'Airtight Bean Canister',
      'Brass Coffee Funnel',
      'Travel Tumbler 350ml',
      'Coorg Roast Beans',
      'Chikmagalur Whole Bean',
      'Medium Dark Espresso',
      'Decaf Swiss Water',
      'Loose Leaf Assam Tea',
      'Darjeeling First Flush',
      'Spiced Masala Chai Tin',
      'Bamboo Tea Scoop',
      'Cast Iron Trivet',
      'Double-Wall Glass Mug',
      'Dosing Cup Matte',
      'Knock Box Compact',
      'Coffee Distribution Tool',
      'Silicone Brewing Coaster',
      'Chai Infuser Strainer',
      'Cold Brew Filter Sock',
      'Roaster Tasting Flight',
    ],
  },
};

function detectCatalogKey(store) {
  const text = `${store.slug} ${store.name}`.toLowerCase();
  if (text.includes('electronic')) return 'electronics';
  if (text.includes('cloth')) return 'clothing';
  if (/clay|ceramic|terracotta|kiln|kora/.test(text)) return 'ceramics';
  if (/brass|timber|kanso|teak|quiet|copper/.test(text)) return 'desk';
  if (/textile|cotton|jaipur|linen|weave/.test(text)) return 'textiles';
  if (/ember|roast|brew|hearth|grain|uji|tea|coffee/.test(text)) return 'coffee';
  return 'ceramics';
}

function deterministicInt(seed, min, max) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (hash >>> 0) / 4294967296;
  return min + Math.floor(normalized * (max - min + 1));
}

async function seedStoreItems() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI must be set.');
  }

  await connectDB(uri);
  const stores = await Store.find().sort({ slug: 1 }).lean();

  let totalAdded = 0;
  let totalExisting = 0;

  for (const store of stores) {
    const existingProducts = await Product.find({ storeId: store._id }).select('name').lean();
    const existingNames = new Set(existingProducts.map((p) => p.name.trim().toLowerCase()));
    const needed = TARGET_PER_STORE - existingProducts.length;
    totalExisting += existingProducts.length;

    if (needed <= 0) {
      console.log(`[skip] ${store.name}: already has ${existingProducts.length} items`);
      continue;
    }

    const catalogKey = detectCatalogKey(store);
    const catalog = CATALOGS[catalogKey];
    const batch = [];
    let candidateIdx = 0;

    while (batch.length < needed) {
      const base = catalog.baseNames[candidateIdx % catalog.baseNames.length];
      const round = Math.floor(candidateIdx / catalog.baseNames.length);
      const name = round === 0 ? base : `${base} Edition ${round + 1}`;
      candidateIdx += 1;

      if (existingNames.has(name.toLowerCase())) {
        continue;
      }
      existingNames.add(name.toLowerCase());

      const photoPool = catalog.photos.length > 0 ? catalog.photos : ALL_VERIFIED_PHOTOS;
      const imageUrl =
        photoPool[(batch.length + candidateIdx) % photoPool.length] || ALL_VERIFIED_PHOTOS[0];
      const rupeePrice = deterministicInt(`${store.slug}:${name}:price`, 249, 2999);
      const pricePaise = Math.round(rupeePrice / 10) * 10 * 100 - 100;
      const stock =
        batch.length % 9 === 0
          ? deterministicInt(`${store.slug}:${name}:stock`, 2, 3)
          : deterministicInt(`${store.slug}:${name}:stock`, 5, 32);

      batch.push({
        storeId: store._id,
        name,
        pricePaise: Math.max(9900, pricePaise),
        stock,
        reserved: 0,
        imageUrl,
        active: true,
      });
    }

    await Product.insertMany(batch);
    totalAdded += batch.length;
    console.log(
      `[added] ${store.name} (${catalogKey}): +${batch.length} items -> ${existingProducts.length + batch.length} total`
    );
  }

  const finalTotal = await Product.countDocuments();
  console.log(
    `\n[done] Stores: ${stores.length} | Previously existing: ${totalExisting} | Added: ${totalAdded} | Final product count: ${finalTotal}`
  );
}

seedStoreItems()
  .catch((err) => {
    console.error('[seed:items] Failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
