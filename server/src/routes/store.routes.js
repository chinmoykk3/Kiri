import { Router } from 'express';
import * as storeController from '../controllers/store.controller.js';

const router = Router();

router.get('/', storeController.listStores);
router.get('/:slug', storeController.getStore);

export default router;
