import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema({
  eventId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  type: {
    type: String,
    enum: ['payment.succeeded', 'payment.failed'],
    required: true,
  },
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true,
    index: true,
  },
  receivedAt: {
    type: Date,
    default: Date.now,
    required: true,
  },
});

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
