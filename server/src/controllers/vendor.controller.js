import {
  createVendorProduct,
  createVendorStore,
  getVendorStore,
  listVendorProducts,
  updateVendorProduct,
  updateVendorStore,
} from '../services/catalog.service.js';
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
