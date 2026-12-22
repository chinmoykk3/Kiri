import {
  processPaymentWebhook,
  replayLastMockWebhook,
  simulateMockPayment,
} from '../services/payment.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const handleWebhook = asyncHandler(async (req, res) => {
  const signature = req.get('X-Kiri-Signature');
  const result = await processPaymentWebhook({
    rawBody: req.body,
    signature,
  });
  res.status(200).json(result);
});

export const mockPay = asyncHandler(async (req, res) => {
  const result = await simulateMockPayment({
    buyerId: req.user._id,
    orderId: req.body.orderId,
    outcome: req.body.outcome,
  });
  res.json(result);
});

export const mockReplay = asyncHandler(async (req, res) => {
  const result = await replayLastMockWebhook({
    buyerId: req.user._id,
    orderId: req.body.orderId,
  });
  res.json(result);
});
