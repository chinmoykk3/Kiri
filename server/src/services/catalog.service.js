import { Store } from '../models/store.model.js';
import { Product } from '../models/product.model.js';
import { AppError } from '../middleware/error.js';

function escapeRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function toStoreDto(store) {
  return {
    id: store._id.toString(),
    ownerId:
      store.ownerId && typeof store.ownerId === 'object' && store.ownerId._id
        ? store.ownerId._id.toString()
        : store.ownerId.toString(),
    name: store.name,
    slug: store.slug,
    bio: store.bio,
    avatarUrl: store.avatarUrl,
    bannerUrl: store.bannerUrl || '',
    adBannerUrl: store.adBannerUrl || '',
    status: store.status,
    createdAt: store.createdAt,
  };
}

export function toProductDto(product, storeMap = null) {
  const storeId = product.storeId.toString();
  const dto = {
    id: product._id.toString(),
    storeId,
    name: product.name,
    pricePaise: product.pricePaise,
    stock: product.stock,
    reserved: product.reserved,
    available: Math.max(0, product.stock - product.reserved),
    imageUrl: product.imageUrl,
    active: product.active,
    createdAt: product.createdAt,
  };

  if (storeMap && storeMap.has(storeId)) {
    dto.store = storeMap.get(storeId);
  }

  return dto;
}

export async function listApprovedStores() {
  const stores = await Store.find({ status: 'approved' })
    .select('ownerId name slug bio avatarUrl adBannerUrl status createdAt')
    .sort({ name: 1 })
    .lean();
  return stores.map(toStoreDto);
}

export async function getPublicStoreBySlug(slug) {
  const store = await Store.findOne({
    slug: slug.trim().toLowerCase(),
    status: 'approved',
  }).lean();

  if (!store) {
    throw new AppError(404, 'STORE_NOT_FOUND', 'Store not found.');
  }

  const products = await Product.find({ storeId: store._id, active: true })
    .sort({ createdAt: -1 })
    .lean();

  return {
    store: toStoreDto(store),
    products: products.map((product) => toProductDto(product)),
  };
}

export async function listPublicProducts({ q, store, page, limit }) {
  const storeFilter = { status: 'approved' };
  if (store) {
    storeFilter.slug = store;
  }

  const approvedStores = await Store.find(storeFilter).select('_id name slug avatarUrl').lean();
  const approvedIds = approvedStores.map((item) => item._id);

  if (approvedIds.length === 0) {
    return {
      products: [],
      pagination: { page, limit, total: 0, totalPages: 0 },
    };
  }

  const storeMap = new Map(
    approvedStores.map((item) => [
      item._id.toString(),
      {
        id: item._id.toString(),
        name: item.name,
        slug: item.slug,
        avatarUrl: item.avatarUrl,
      },
    ])
  );

  const productFilter = { storeId: { $in: approvedIds }, active: true };
  if (q) {
    productFilter.name = { $regex: escapeRegex(q), $options: 'i' };
  }

  const skip = (page - 1) * limit;
  const [products, total] = await Promise.all([
    Product.find(productFilter)
      .select('storeId name pricePaise stock reserved imageUrl active createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(productFilter),
  ]);

  return {
    products: products.map((product) => toProductDto(product, storeMap)),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getVendorStore(ownerId) {
  const store = await Store.findOne({ ownerId }).lean();
  return store ? toStoreDto(store) : null;
}

export async function requireVendorStore(ownerId) {
  const store = await Store.findOne({ ownerId }).lean();
  if (!store) {
    throw new AppError(404, 'STORE_NOT_FOUND', 'Create your store first.');
  }
  return store;
}

export async function createVendorStore(
  ownerId,
  { name, slug, bio, avatarUrl, bannerUrl = '', adBannerUrl = '' }
) {
  const existingOwnerStore = await Store.findOne({ ownerId }).lean();
  if (existingOwnerStore) {
    throw new AppError(409, 'STORE_EXISTS', 'You already have a store.');
  }

  try {
    const store = await Store.create({
      ownerId,
      name,
      slug,
      bio,
      avatarUrl,
      bannerUrl,
      adBannerUrl,
      status: 'pending',
    });
    return toStoreDto(store);
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(409, 'SLUG_TAKEN', 'That store handle is already taken.');
    }
    throw err;
  }
}

export async function updateVendorStore(ownerId, updates) {
  const store = await Store.findOneAndUpdate(
    { ownerId },
    { $set: updates },
    { returnDocument: 'after', runValidators: true }
  ).lean();

  if (!store) {
    throw new AppError(404, 'STORE_NOT_FOUND', 'Create your store first.');
  }

  return toStoreDto(store);
}

export async function listVendorProducts(ownerId) {
  const store = await requireVendorStore(ownerId);
  const products = await Product.find({ storeId: store._id }).sort({ createdAt: -1 }).lean();
  return products.map((product) => toProductDto(product));
}

export async function createVendorProduct(ownerId, { name, pricePaise, stock, imageUrl, active }) {
  const store = await requireVendorStore(ownerId);
  const product = await Product.create({
    storeId: store._id,
    name,
    pricePaise,
    stock,
    reserved: 0,
    imageUrl,
    active,
  });
  return toProductDto(product);
}

export async function updateVendorProduct(ownerId, productId, updates) {
  const store = await requireVendorStore(ownerId);
  const baseFilter = { _id: productId, storeId: store._id };
  const filter =
    updates.stock !== undefined ? { ...baseFilter, reserved: { $lte: updates.stock } } : baseFilter;

  const updated = await Product.findOneAndUpdate(
    filter,
    { $set: updates },
    { returnDocument: 'after', runValidators: true }
  ).lean();

  if (!updated) {
    if (updates.stock !== undefined) {
      const existing = await Product.findOne(baseFilter).select('reserved').lean();
      if (existing) {
        throw new AppError(
          409,
          'STOCK_BELOW_RESERVED',
          `Stock cannot be lower than the ${existing.reserved} reserved unit(s).`
        );
      }
    }
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  }

  return toProductDto(updated);
}

export async function deleteVendorProduct(ownerId, productId) {
  const store = await requireVendorStore(ownerId);
  const baseFilter = { _id: productId, storeId: store._id };
  const deleted = await Product.findOneAndDelete({ ...baseFilter, reserved: 0 }).lean();

  if (!deleted) {
    const existing = await Product.findOne(baseFilter).select('reserved name').lean();
    if (existing) {
      throw new AppError(
        409,
        'PRODUCT_RESERVED',
        `Cannot delete "${existing.name}" while ${existing.reserved} unit(s) are reserved in active checkouts.`
      );
    }
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  }

  return { id: deleted._id.toString(), deleted: true };
}

export async function listAllStores() {
  const stores = await Store.find()
    .populate('ownerId', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  return stores.map((store) => ({
    ...toStoreDto(store),
    owner: store.ownerId
      ? {
          id: store.ownerId._id.toString(),
          name: store.ownerId.name,
          email: store.ownerId.email,
        }
      : null,
  }));
}

export async function updateStoreStatus(storeId, status) {
  const store = await Store.findByIdAndUpdate(
    storeId,
    { $set: { status } },
    { returnDocument: 'after', runValidators: true }
  ).lean();

  if (!store) {
    throw new AppError(404, 'STORE_NOT_FOUND', 'Store not found.');
  }

  return toStoreDto(store);
}
