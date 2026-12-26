import { z } from 'zod';

const catalogBillItemSchema = z.object({
  productId: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{24}$/, 'Invalid productId.')
    .transform((id) => id.toLowerCase()),
  qty: z.number().int().min(1, 'Quantity must be at least 1.').max(999),
});

const customBillItemSchema = z.object({
  productId: z.null().optional(),
  name: z.string().trim().min(2, 'Item name must be at least 2 characters.').max(120),
  pricePaise: z.number().int().min(1, 'Price must be at least 1 paisa.').max(100_000_000),
  qty: z.number().int().min(1, 'Quantity must be at least 1.').max(999),
});

export const createBillSchema = z.object({
  items: z
    .array(z.union([catalogBillItemSchema, customBillItemSchema]))
    .min(1, 'Add at least one item to the bill.')
    .max(50, 'At most 50 line items per bill.'),
  customerName: z.string().trim().max(100).optional().default(''),
  customerPhone: z.string().trim().max(20).optional().default(''),
  paymentMethod: z.enum(['cash', 'upi', 'card']),
  discountPaise: z.number().int().min(0).max(100_000_000).optional().default(0),
  taxRatePercent: z.number().min(0).max(28).optional().default(0),
  amountTenderedPaise: z.number().int().min(0).max(100_000_000).nullable().optional().default(null),
  notes: z.string().trim().max(240).optional().default(''),
});

export const listBillsQuerySchema = z.object({
  status: z.enum(['paid', 'void']).optional(),
  paymentMethod: z.enum(['cash', 'upi', 'card']).optional(),
  q: z.string().trim().max(80).optional().default(''),
});
