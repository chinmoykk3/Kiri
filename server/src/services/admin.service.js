import mongoose from 'mongoose';
import { User } from '../models/user.model.js';
import { Store } from '../models/store.model.js';
import { Product } from '../models/product.model.js';
import { Order } from '../models/order.model.js';
import { OtpCode } from '../models/otpCode.model.js';
import { AppError } from '../middleware/error.js';
import { toProductDto } from './catalog.service.js';

export async function listAllUsers() {
  const users = await User.find().sort({ createdAt: -1 }).lean();
  const stores = await Store.find().select('ownerId name slug status').lean();
  const storeByOwner = new Map(stores.map((s) => [s.ownerId.toString(), s]));

  return users.map((user) => {
    const id = user._id.toString();
    const store = storeByOwner.get(id);
    return {
      id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified !== false,
      store: store
        ? {
            id: store._id.toString(),
            name: store.name,
            slug: store.slug,
            status: store.status,
          }
        : null,
      createdAt: user.createdAt,
    };
  });
}

export async function listAllProducts() {
  const [products, stores] = await Promise.all([
    Product.find().sort({ createdAt: -1 }).lean(),
    Store.find().select('name slug status').lean(),
  ]);

  const storeMap = new Map(
    stores.map((s) => [
      s._id.toString(),
      { id: s._id.toString(), name: s.name, slug: s.slug, status: s.status },
    ])
  );

  return products.map((product) => toProductDto(product, storeMap));
}

export async function deleteProductAsAdmin(productId) {
  const deleted = await Product.findOneAndDelete({ _id: productId, reserved: 0 }).lean();

  if (!deleted) {
    const existing = await Product.findById(productId).select('reserved name').lean();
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

export async function deleteUserAsAdmin(targetUserId, actingAdminId) {
  if (targetUserId === actingAdminId.toString()) {
    throw new AppError(409, 'CANNOT_DELETE_SELF', 'You cannot delete your own admin account.');
  }

  const target = await User.findById(targetUserId).lean();
  if (!target) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
  }
  if (target.role === 'admin') {
    throw new AppError(409, 'CANNOT_DELETE_ADMIN', 'Admin accounts cannot be deleted.');
  }

  if (target.role === 'buyer') {
    const pendingOrder = await Order.exists({ buyerId: target._id, status: 'pending' });
    if (pendingOrder) {
      throw new AppError(
        409,
        'HAS_PENDING_ORDERS',
        'Cannot delete a buyer with pending checkout reservations.'
      );
    }
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (target.role === 'vendor') {
        const store = await Store.findOne({ ownerId: target._id }).session(session).lean();
        if (store) {
          const reservedProduct = await Product.exists({
            storeId: store._id,
            reserved: { $gt: 0 },
          }).session(session);
          if (reservedProduct) {
            throw new AppError(
              409,
              'HAS_ACTIVE_RESERVATIONS',
              'Cannot delete a vendor whose products have active checkout reservations.'
            );
          }
          await Product.deleteMany({ storeId: store._id }, { session });
          await Store.deleteOne({ _id: store._id }, { session });
        }
      }

      await OtpCode.deleteMany({ email: target.email }, { session });
      await User.deleteOne({ _id: target._id }, { session });
    });
  } finally {
    await session.endSession();
  }

  return { id: targetUserId, deleted: true };
}
