import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Order } from '../models/order.model.js';
import { Product } from '../models/product.model.js';
import { Store } from '../models/store.model.js';
import { AppError } from '../middleware/error.js';

function getReservationMinutes() {
  const value = Number(process.env.RESERVATION_MINUTES);
  return Number.isFinite(value) && value > 0 ? value : 10;
}

function canonicalizeItems(items) {
  const merged = new Map();
  for (const item of items) {
    const normalizedId = item.productId.toLowerCase();
    merged.set(normalizedId, (merged.get(normalizedId) || 0) + item.qty);
  }
  return Array.from(merged.entries())
    .map(([productId, qty]) => ({ productId, qty }))
    .sort((a, b) => a.productId.localeCompare(b.productId));
}

function hashCanonicalItems(canonicalItems) {
  return crypto.createHash('sha256').update(JSON.stringify(canonicalItems)).digest('hex');
}

export function toOrderDto(order) {
  return {
    id: order._id.toString(),
    buyerId: order.buyerId.toString(),
    items: order.items.map((item) => ({
      productId: item.productId.toString(),
      storeId: item.storeId.toString(),
      name: item.name,
      pricePaise: item.pricePaise,
      qty: item.qty,
      fulfilment: item.fulfilment,
    })),
    totalPaise: order.totalPaise,
    status: order.status,
    expiresAt: order.expiresAt,
    paidAt: order.paidAt ?? null,
    expiredAt: order.expiredAt ?? null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

function resolveExistingOrder(existing, requestHash) {
  if (existing.requestHash !== requestHash) {
    throw new AppError(
      409,
      'IDEMPOTENCY_MISMATCH',
      'Idempotency-Key was already used for a different cart.'
    );
  }
  return { order: toOrderDto(existing), replayed: true };
}

export async function createCheckoutOrder({ buyerId, items, idempotencyKey }) {
  const canonicalItems = canonicalizeItems(items);
  const requestHash = hashCanonicalItems(canonicalItems);

  const existing = await Order.findOne({ buyerId, idempotencyKey }).lean();
  if (existing) {
    return resolveExistingOrder(existing, requestHash);
  }

  const session = await mongoose.startSession();
  let createdOrder = null;

  try {
    await session.withTransaction(async () => {
      const orderItems = [];
      let totalPaise = 0;

      for (const { productId, qty } of canonicalItems) {
        const reservedProduct = await Product.findOneAndUpdate(
          {
            _id: productId,
            active: true,
            $expr: { $gte: [{ $subtract: ['$stock', '$reserved'] }, qty] },
          },
          { $inc: { reserved: qty } },
          { session, returnDocument: 'after' }
        ).lean();

        if (!reservedProduct) {
          const current = await Product.findById(productId).session(session).lean();
          if (!current || !current.active) {
            throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Product is no longer available.');
          }
          const available = Math.max(0, current.stock - current.reserved);
          throw new AppError(
            409,
            'OUT_OF_STOCK',
            `Only ${available} left for ${current.name}. Lower the quantity.`
          );
        }

        const store = await Store.findById(reservedProduct.storeId).session(session).lean();
        if (!store || store.status !== 'approved') {
          throw new AppError(
            409,
            'STORE_UNAVAILABLE',
            `Store for "${reservedProduct.name}" is not currently accepting orders.`
          );
        }

        totalPaise += reservedProduct.pricePaise * qty;
        orderItems.push({
          productId: reservedProduct._id,
          storeId: reservedProduct.storeId,
          name: reservedProduct.name,
          pricePaise: reservedProduct.pricePaise,
          qty,
          fulfilment: 'pending',
        });
      }

      const expiresAt = new Date(Date.now() + getReservationMinutes() * 60 * 1000);
      const [order] = await Order.create(
        [
          {
            buyerId,
            items: orderItems,
            totalPaise,
            status: 'pending',
            expiresAt,
            idempotencyKey,
            requestHash,
          },
        ],
        { session }
      );
      createdOrder = order;
    });
  } catch (err) {
    if (err.code === 11000) {
      const winner = await Order.findOne({ buyerId, idempotencyKey }).lean();
      if (winner) {
        return resolveExistingOrder(winner, requestHash);
      }
    }
    throw err;
  } finally {
    await session.endSession();
  }

  return { order: toOrderDto(createdOrder), replayed: false };
}

export async function listBuyerOrders(buyerId) {
  const orders = await Order.find({ buyerId }).sort({ createdAt: -1 }).lean();
  return orders.map(toOrderDto);
}

export async function getBuyerOrder(buyerId, orderId) {
  const order = await Order.findOne({ _id: orderId, buyerId }).lean();
  if (!order) {
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
  }
  return toOrderDto(order);
}
