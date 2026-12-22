import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { adminStoreStatusSchema, objectIdParamSchema } from '../validators/catalog.validator.js';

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

export default router;
