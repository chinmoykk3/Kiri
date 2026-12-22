import { getPublicStoreBySlug, listApprovedStores } from '../services/catalog.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listStores = asyncHandler(async (_req, res) => {
  const stores = await listApprovedStores();
  res.json({ stores });
});

export const getStore = asyncHandler(async (req, res) => {
  const result = await getPublicStoreBySlug(req.params.slug);
  res.json(result);
});
