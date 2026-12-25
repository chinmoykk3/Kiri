import { Router } from 'express';
import * as vendorController from '../controllers/vendor.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createProductSchema,
  createStoreSchema,
  objectIdParamSchema,
  updateProductSchema,
  updateStoreSchema,
} from '../validators/catalog.validator.js';

const router = Router();

router.use(requireAuth, requireRole('vendor'));

router.get('/store', vendorController.getMyStore);
router.post('/store', validate(createStoreSchema), vendorController.createMyStore);
router.patch('/store', validate(updateStoreSchema), vendorController.updateMyStore);

router.get('/products', vendorController.getMyProducts);
router.post('/products', validate(createProductSchema), vendorController.createMyProduct);
router.patch(
  '/products/:id',
  validate(objectIdParamSchema, 'params'),
  validate(updateProductSchema),
  vendorController.updateMyProduct
);
router.delete(
  '/products/:id',
  validate(objectIdParamSchema, 'params'),
  vendorController.deleteMyProduct
);

router.get('/orders', vendorController.getMyOrders);
router.patch(
  '/orders/:id/ship',
  validate(objectIdParamSchema, 'params'),
  vendorController.shipOrder
);
router.get('/stats', vendorController.getMyStats);

export default router;
