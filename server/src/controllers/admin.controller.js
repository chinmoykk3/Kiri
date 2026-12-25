import { listAllStores, updateStoreStatus } from '../services/catalog.service.js';
import { getAdminStats } from '../services/dashboard.service.js';
import {
  deleteProductAsAdmin,
  deleteUserAsAdmin,
  listAllProducts,
  listAllUsers,
} from '../services/admin.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getStats = asyncHandler(async (_req, res) => {
  const stats = await getAdminStats();
  res.json(stats);
});

export const getStores = asyncHandler(async (_req, res) => {
  const stores = await listAllStores();
  res.json({ stores });
});

export const patchStoreStatus = asyncHandler(async (req, res) => {
  const store = await updateStoreStatus(req.params.id, req.body.status);
  res.json({ store });
});

export const getUsers = asyncHandler(async (_req, res) => {
  const users = await listAllUsers();
  res.json({ users });
});

export const removeUser = asyncHandler(async (req, res) => {
  const result = await deleteUserAsAdmin(req.params.id, req.user._id);
  res.json(result);
});

export const getProducts = asyncHandler(async (_req, res) => {
  const products = await listAllProducts();
  res.json({ products });
});

export const removeProduct = asyncHandler(async (req, res) => {
  const result = await deleteProductAsAdmin(req.params.id);
  res.json(result);
});
