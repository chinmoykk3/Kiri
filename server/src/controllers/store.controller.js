import { getPublicStoreBySlug, listApprovedStores } from '../services/catalog.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listStores = asyncHandler(async (_req, res) => {
  const stores = await listApprovedStores();
  res.set('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=60');
  res.json({ stores });
});

export const getStore = asyncHandler(async (req, res) => {
  const result = await getPublicStoreBySlug(req.params.slug);
  res.set('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=120');
  res.json(result);
});
