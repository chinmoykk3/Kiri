import { Router } from 'express';
import * as productController from '../controllers/product.controller.js';
import { validate } from '../middleware/validate.js';
import { listProductsQuerySchema } from '../validators/catalog.validator.js';

const router = Router();

router.get('/', validate(listProductsQuerySchema, 'query'), productController.listProducts);

export default router;
