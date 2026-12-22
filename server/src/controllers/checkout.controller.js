import { AppError } from '../middleware/error.js';
import {
  createCheckoutOrder,
  getBuyerOrder,
  listBuyerOrders,
} from '../services/checkout.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const checkout = asyncHandler(async (req, res) => {
  const rawKey = req.get('Idempotency-Key');
  const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim() : '';

  if (!idempotencyKey || idempotencyKey.length > 128) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Provide a valid Idempotency-Key header (1 to 128 characters).'
    );
  }

  const { order, replayed } = await createCheckoutOrder({
    buyerId: req.user._id,
    items: req.body.items,
    idempotencyKey,
  });

  res.status(replayed ? 200 : 201).json({ order });
});

export const listOrders = asyncHandler(async (req, res) => {
  const orders = await listBuyerOrders(req.user._id);
  res.json({ orders });
});

export const getOrder = asyncHandler(async (req, res) => {
  const order = await getBuyerOrder(req.user._id, req.params.id);
  res.json({ order });
});
