import { z } from 'zod';
import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { adminStoreStatusSchema, objectIdParamSchema } from '../validators/catalog.validator.js';

const adminProductActiveSchema = z.object({ active: z.boolean() });

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/stats', adminController.getStats);
router.get('/stores', adminController.getStores);
router.patch(
  '/stores/:id',
  validate(objectIdParamSchema, 'params'),
  validate(adminStoreStatusSchema),
  adminController.patchStoreStatus
);

router.get('/users', adminController.getUsers);
router.delete('/users/:id', validate(objectIdParamSchema, 'params'), adminController.removeUser);

router.get('/products', adminController.getProducts);
router.patch(
  '/products/:id',
  validate(objectIdParamSchema, 'params'),
  validate(adminProductActiveSchema),
  adminController.patchProductActive
);
router.delete(
  '/products/:id',
  validate(objectIdParamSchema, 'params'),
  adminController.removeProduct
);

router.get('/orders', adminController.getOrders);
router.patch(
  '/orders/:id/refund',
  validate(objectIdParamSchema, 'params'),
  adminController.refundOrder
);

export default router;
