import {
  createVendorBill,
  getVendorBill,
  listVendorBills,
  voidVendorBill,
} from '../services/billing.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMyBills = asyncHandler(async (req, res) => {
  const result = await listVendorBills(req.user._id, req.query);
  res.json(result);
});

export const getMyBill = asyncHandler(async (req, res) => {
  const bill = await getVendorBill(req.user._id, req.params.id);
  res.json({ bill });
});

export const createMyBill = asyncHandler(async (req, res) => {
  const idempotencyKey = req.get('Idempotency-Key') || '';
  const { invoice, idempotentReplay } = await createVendorBill(
    req.user._id,
    req.body,
    idempotencyKey
  );
  res.status(idempotentReplay ? 200 : 201).json({ bill: invoice, idempotentReplay });
});

export const voidMyBill = asyncHandler(async (req, res) => {
  const bill = await voidVendorBill(req.user._id, req.params.id);
  res.json({ bill });
});
