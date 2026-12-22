import { z } from 'zod';

const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid product ID.')
  .transform((value) => value.toLowerCase());

export const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: objectIdSchema,
        qty: z.number().int('Quantity must be an integer.').positive('Quantity must be >= 1.'),
      })
    )
    .min(1, 'Cart cannot be empty.')
    .max(50, 'Too many items in one checkout.'),
});
