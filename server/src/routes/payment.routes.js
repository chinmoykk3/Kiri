import { Router } from 'express';
import * as paymentController from '../controllers/payment.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { mockPaySchema, mockReplaySchema } from '../validators/payment.validator.js';

export const webhookRouter = Router();
webhookRouter.post('/payment', paymentController.handleWebhook);

export const mockGatewayRouter = Router();
mockGatewayRouter.use(requireAuth);
mockGatewayRouter.post('/pay', validate(mockPaySchema), paymentController.mockPay);
mockGatewayRouter.post('/replay', validate(mockReplaySchema), paymentController.mockReplay);
