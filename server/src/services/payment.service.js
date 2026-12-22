import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Order } from '../models/order.model.js';
import { Product } from '../models/product.model.js';
import { WebhookEvent } from '../models/webhookEvent.model.js';
import { AppError } from '../middleware/error.js';
import { webhookPayloadSchema } from '../validators/payment.validator.js';
import { getBuyerOrder } from './checkout.service.js';

function getWebhookSecret() {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) {
    throw new Error('WEBHOOK_SECRET is not set.');
  }
  return secret;
}

export function isMockPaymentsMode() {
  return process.env.PAYMENTS_MODE === 'mock';
}

export function signWebhookPayload(rawBody) {
  return crypto.createHmac('sha256', getWebhookSecret()).update(rawBody).digest('hex');
}

export function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!Buffer.isBuffer(rawBody) || typeof signatureHeader !== 'string') {
    return false;
  }

  const provided = signatureHeader.trim();
  if (!/^[a-fA-F0-9]{64}$/.test(provided)) {
    return false;
  }

  const expected = signWebhookPayload(rawBody);
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(provided, 'hex'));
}

export async function processPaymentWebhook({ rawBody, signature }) {
  if (!verifyWebhookSignature(rawBody, signature)) {
    throw new AppError(401, 'INVALID_SIGNATURE', 'Invalid webhook signature.');
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'Webhook body must be valid JSON.');
  }

  const validation = webhookPayloadSchema.safeParse(parsedJson);
  if (!validation.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid webhook payload.');
  }

  const { eventId, type, orderId } = validation.data;
  const session = await mongoose.startSession();
  let outcome = 'ignored';

  try {
    await session.withTransaction(async () => {
      await WebhookEvent.create(
        [
          {
            eventId,
            type,
            orderId,
            receivedAt: new Date(),
          },
        ],
        { session }
      );

      if (type === 'payment.succeeded') {
        const paidOrder = await Order.findOneAndUpdate(
          { _id: orderId, status: 'pending' },
          { $set: { status: 'paid', paidAt: new Date() } },
          { session, returnDocument: 'after' }
        ).lean();

        if (paidOrder) {
          for (const item of paidOrder.items) {
            await Product.findOneAndUpdate(
              { _id: item.productId },
              { $inc: { stock: -item.qty, reserved: -item.qty } },
              { session }
            );
          }
          outcome = 'paid';
          return;
        }

        const lateOrder = await Order.findOneAndUpdate(
          { _id: orderId, status: { $in: ['failed', 'expired'] } },
          { $set: { status: 'refund_required' } },
          { session, returnDocument: 'after' }
        ).lean();

        if (lateOrder) {
          outcome = 'refund_required';
          return;
        }

        outcome = 'no_op';
        return;
      }

      // payment.failed
      const failedOrder = await Order.findOneAndUpdate(
        { _id: orderId, status: 'pending' },
        { $set: { status: 'failed' } },
        { session, returnDocument: 'after' }
      ).lean();

      if (failedOrder) {
        for (const item of failedOrder.items) {
          await Product.findOneAndUpdate(
            { _id: item.productId },
            { $inc: { reserved: -item.qty } },
            { session }
          );
        }
        outcome = 'failed';
        return;
      }

      outcome = 'no_op';
    });
  } catch (err) {
    if (err.code === 11000) {
      return { ok: true, duplicate: true, outcome: 'duplicate' };
    }
    throw err;
  } finally {
    await session.endSession();
  }

  return { ok: true, duplicate: false, outcome };
}

function assertMockMode() {
  if (!isMockPaymentsMode()) {
    throw new AppError(404, 'NOT_FOUND', 'Mock payment gateway is disabled.');
  }
}

export async function simulateMockPayment({ buyerId, orderId, outcome }) {
  assertMockMode();
  await getBuyerOrder(buyerId, orderId);

  const event = {
    eventId: `evt_${crypto.randomUUID()}`,
    type: outcome === 'pay' ? 'payment.succeeded' : 'payment.failed',
    orderId,
  };
  const rawBody = Buffer.from(JSON.stringify(event), 'utf8');
  const signature = signWebhookPayload(rawBody);
  const webhook = await processPaymentWebhook({ rawBody, signature });
  const order = await getBuyerOrder(buyerId, orderId);

  return { event, webhook, order };
}

export async function replayLastMockWebhook({ buyerId, orderId }) {
  assertMockMode();
  await getBuyerOrder(buyerId, orderId);

  const lastEvent = await WebhookEvent.findOne({ orderId }).sort({ receivedAt: -1 }).lean();
  if (!lastEvent) {
    throw new AppError(
      404,
      'NO_WEBHOOK_EVENT',
      'No payment webhook has been sent for this order yet.'
    );
  }

  const event = {
    eventId: lastEvent.eventId,
    type: lastEvent.type,
    orderId: lastEvent.orderId.toString(),
  };
  const rawBody = Buffer.from(JSON.stringify(event), 'utf8');
  const signature = signWebhookPayload(rawBody);
  const webhook = await processPaymentWebhook({ rawBody, signature });
  const order = await getBuyerOrder(buyerId, orderId);

  return { event, webhook, order };
}
