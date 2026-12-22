import mongoose from 'mongoose';
import { Order } from '../models/order.model.js';
import { Product } from '../models/product.model.js';

export async function expireReservations(now = new Date()) {
  const candidates = await Order.find({
    status: 'pending',
    expiresAt: { $lte: now },
  })
    .select('_id')
    .sort({ expiresAt: 1 })
    .limit(100)
    .lean();

  let expiredCount = 0;

  for (const candidate of candidates) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const expiredOrder = await Order.findOneAndUpdate(
          { _id: candidate._id, status: 'pending', expiresAt: { $lte: now } },
          { $set: { status: 'expired', expiredAt: now } },
          { session, returnDocument: 'after' }
        ).lean();

        if (!expiredOrder) {
          return;
        }

        for (const item of expiredOrder.items) {
          await Product.findOneAndUpdate(
            { _id: item.productId },
            { $inc: { reserved: -item.qty } },
            { session }
          );
        }

        expiredCount += 1;
      });
    } finally {
      await session.endSession();
    }
  }

  return expiredCount;
}

export function startExpiryJob(intervalMs = 30_000) {
  const timer = setInterval(() => {
    expireReservations().catch((err) => {
      console.error('[expiry-job] Failed:', err);
    });
  }, intervalMs);

  timer.unref();
  return () => clearInterval(timer);
}
