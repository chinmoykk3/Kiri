import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid order ID.');

export const webhookPayloadSchema = z.object({
  eventId: z.string().trim().min(1).max(128),
  type: z.enum(['payment.succeeded', 'payment.failed']),
  orderId: objectIdSchema,
});

export const mockPaySchema = z.object({
  orderId: objectIdSchema,
  outcome: z.enum(['pay', 'fail']),
});

export const mockReplaySchema = z.object({
  orderId: objectIdSchema,
});
