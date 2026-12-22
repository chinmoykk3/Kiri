import { Router } from 'express';
import * as checkoutController from '../controllers/checkout.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { checkoutSchema } from '../validators/checkout.validator.js';
import { objectIdParamSchema } from '../validators/catalog.validator.js';

export const checkoutRouter = Router();
checkoutRouter.post(
  '/',
  requireAuth,
  requireRole('buyer'),
  validate(checkoutSchema),
  checkoutController.checkout
);

export const ordersRouter = Router();
ordersRouter.use(requireAuth);
ordersRouter.get('/', checkoutController.listOrders);
ordersRouter.get('/:id', validate(objectIdParamSchema, 'params'), checkoutController.getOrder);
