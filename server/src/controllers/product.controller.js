import { listPublicProducts } from '../services/catalog.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listProducts = asyncHandler(async (req, res) => {
  const result = await listPublicProducts(req.query);
  res.json(result);
});
