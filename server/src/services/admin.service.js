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

export async function setProductActiveAsAdmin(productId, active) {
  const updated = await Product.findByIdAndUpdate(
    productId,
    { $set: { active } },
    { returnDocument: 'after', runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  }

  const store = await Store.findById(updated.storeId).select('name slug status').lean();
  const storeMap = store
    ? new Map([
        [
          store._id.toString(),
          { id: store._id.toString(), name: store.name, slug: store.slug, status: store.status },
        ],
      ])
    : null;

  return toProductDto(updated, storeMap);
}

export async function listAllOrders() {
  const orders = await Order.find()
    .populate('buyerId', 'name email')
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  return orders.map((order) => ({
    id: order._id.toString(),
    buyer: order.buyerId
      ? {
          id: order.buyerId._id.toString(),
          name: order.buyerId.name,
          email: order.buyerId.email,
        }
      : null,
    status: order.status,
    totalPaise: order.totalPaise,
    itemCount: order.items.reduce((sum, item) => sum + item.qty, 0),
    storeCount: new Set(order.items.map((item) => item.storeId.toString())).size,
    items: order.items.map((item) => `${item.name} × ${item.qty}`),
    createdAt: order.createdAt,
    paidAt: order.paidAt ?? null,
    refundedAt: order.refundedAt ?? null,
  }));
}

export async function markOrderRefunded(orderId) {
  const updated = await Order.findOneAndUpdate(
    { _id: orderId, status: 'refund_required' },
    { $set: { status: 'refunded', refundedAt: new Date() } },
    { returnDocument: 'after' }
  )
    .populate('buyerId', 'name email')
    .lean();

  if (!updated) {
    const existing = await Order.findById(orderId).select('status').lean();
    if (existing) {
      throw new AppError(
        409,
        'ORDER_NOT_REFUNDABLE',
        'Only orders marked refund_required can be marked refunded.'
      );
    }
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
  }

  return {
    id: updated._id.toString(),
    buyer: updated.buyerId
      ? {
          id: updated.buyerId._id.toString(),
          name: updated.buyerId.name,
          email: updated.buyerId.email,
        }
      : null,
    status: updated.status,
    totalPaise: updated.totalPaise,
    itemCount: updated.items.reduce((sum, item) => sum + item.qty, 0),
    storeCount: new Set(updated.items.map((item) => item.storeId.toString())).size,
    items: updated.items.map((item) => `${item.name} × ${item.qty}`),
    createdAt: updated.createdAt,
    paidAt: updated.paidAt ?? null,
    refundedAt: updated.refundedAt ?? null,
  };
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
