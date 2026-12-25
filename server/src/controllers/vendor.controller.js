import {
  createVendorProduct,
  createVendorStore,
  deleteVendorProduct,
  getVendorStore,
  listVendorProducts,
  updateVendorProduct,
  updateVendorStore,
} from '../services/catalog.service.js';
import {
  getVendorStats,
  listVendorOrders,
  shipVendorOrderItems,
} from '../services/dashboard.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMyStore = asyncHandler(async (req, res) => {
  const store = await getVendorStore(req.user._id);
  res.json({ store });
});

export const createMyStore = asyncHandler(async (req, res) => {
  const store = await createVendorStore(req.user._id, req.body);
  res.status(201).json({ store });
});

export const updateMyStore = asyncHandler(async (req, res) => {
  const store = await updateVendorStore(req.user._id, req.body);
  res.json({ store });
});

export const getMyProducts = asyncHandler(async (req, res) => {
  const products = await listVendorProducts(req.user._id);
  res.json({ products });
});

export const createMyProduct = asyncHandler(async (req, res) => {
  const product = await createVendorProduct(req.user._id, req.body);
  res.status(201).json({ product });
});

export const updateMyProduct = asyncHandler(async (req, res) => {
  const product = await updateVendorProduct(req.user._id, req.params.id, req.body);
  res.json({ product });
});

export const deleteMyProduct = asyncHandler(async (req, res) => {
  const result = await deleteVendorProduct(req.user._id, req.params.id);
  res.json(result);
});

export const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await listVendorOrders(req.user._id);
  res.json({ orders });
});

export const shipOrder = asyncHandler(async (req, res) => {
  const order = await shipVendorOrderItems(req.user._id, req.params.id);
  res.json({ order });
});

export const getMyStats = asyncHandler(async (req, res) => {
  const stats = await getVendorStats(req.user._id);
  res.json(stats);
});
