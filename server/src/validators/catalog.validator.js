import { z } from 'zod';

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Slug must be at least 2 characters.')
  .max(50, 'Slug must be at most 50 characters.')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens only.');

export const objectIdParamSchema = z.object({
  id: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID.'),
});

const BUILTIN_AVATAR_RE = /^\/avatars\/avatar-(0[1-9]|[12][0-9]|30)\.svg$/;

const avatarUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => {
      if (val === '' || BUILTIN_AVATAR_RE.test(val)) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Choose a built-in avatar or provide an http/https URL.' }
  );

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

const imageUrlOrDataSchema = z
  .string()
  .trim()
  .max(350_000, 'Uploaded image is too large (max ~250 KB after compression).')
  .refine(
    (val) => {
      if (val === '') return true;
      if (SAFE_IMAGE_DATA_URL_RE.test(val)) return true;
      if (val.length > 500) return false;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Provide an http/https image URL or upload a JPEG, PNG, WebP, or GIF image.' }
  );

export const createStoreSchema = z.object({
  name: z.string().trim().min(2, 'Store name must be at least 2 characters.').max(80),
  slug: slugSchema,
  bio: z.string().trim().max(400).optional().default(''),
  avatarUrl: avatarUrlSchema.optional().default(''),
  bannerUrl: imageUrlOrDataSchema.optional().default(''),
  adBannerUrl: imageUrlOrDataSchema.optional().default(''),
});

export const updateStoreSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    bio: z.string().trim().max(400).optional(),
    avatarUrl: avatarUrlSchema.optional(),
    bannerUrl: imageUrlOrDataSchema.optional(),
    adBannerUrl: imageUrlOrDataSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const adminStoreStatusSchema = z.object({
  status: z.enum(['approved', 'suspended']),
});

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name must be at least 2 characters.').max(120),
  pricePaise: z.number().int('Price must be integer paise.').positive('Price must be positive.'),
  stock: z.number().int('Stock must be an integer.').min(0, 'Stock cannot be negative.'),
  imageUrl: imageUrlOrDataSchema.optional().default(''),
  active: z.boolean().optional().default(true),
});

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    pricePaise: z.number().int().positive().optional(),
    stock: z.number().int().min(0).optional(),
    imageUrl: imageUrlOrDataSchema.optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const listProductsQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  store: z.string().trim().toLowerCase().max(50).optional().default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});
