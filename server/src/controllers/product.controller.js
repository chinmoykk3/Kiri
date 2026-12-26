import { listPublicProducts } from '../services/catalog.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listProducts = asyncHandler(async (req, res) => {
  const result = await listPublicProducts(req.query);
  res.set('Cache-Control', 'public, max-age=10, s-maxage=30, stale-while-revalidate=60');
  res.json(result);
});
