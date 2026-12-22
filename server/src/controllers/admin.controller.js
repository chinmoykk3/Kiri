import { listAllStores, updateStoreStatus } from '../services/catalog.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getStores = asyncHandler(async (_req, res) => {
  const stores = await listAllStores();
  res.json({ stores });
});

export const patchStoreStatus = asyncHandler(async (req, res) => {
  const store = await updateStoreStatus(req.params.id, req.body.status);
  res.json({ store });
});
