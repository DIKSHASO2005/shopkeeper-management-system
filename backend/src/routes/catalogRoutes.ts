import { Router } from 'express';
import * as catalogController from '../controllers/catalogController.js';
import { authenticate, requireActiveSubscription, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  createProductSchema,
  productQuerySchema,
  saveCategorySchema,
  updateProductSchema,
} from '../validators/catalogInventoryValidators.js';

export const categoriesRouter = Router();
categoriesRouter.use(authenticate());
categoriesRouter.get('/', requirePermission('product:read'), catalogController.listCategories);
categoriesRouter.post(
  '/',
  requireActiveSubscription,
  requirePermission('category:manage'),
  validate({ body: saveCategorySchema }),
  catalogController.createCategory
);
categoriesRouter.patch(
  '/:id',
  requireActiveSubscription,
  requirePermission('category:manage'),
  validate({ body: saveCategorySchema }),
  catalogController.updateCategory
);

export const productsRouter = Router();
productsRouter.use(authenticate());
productsRouter.get(
  '/',
  requirePermission('product:read'),
  validate({ query: productQuerySchema }),
  catalogController.listProducts
);
productsRouter.get('/barcode/:code', requirePermission('product:read'), catalogController.getProductByBarcode);
productsRouter.get('/:id', requirePermission('product:read'), catalogController.getProduct);
productsRouter.post(
  '/',
  requireActiveSubscription,
  requirePermission('product:create'),
  validate({ body: createProductSchema }),
  catalogController.createProduct
);
productsRouter.patch(
  '/:id',
  requireActiveSubscription,
  requirePermission('product:update'),
  validate({ body: updateProductSchema }),
  catalogController.updateProduct
);
productsRouter.patch(
  '/:id/toggle-active',
  requireActiveSubscription,
  requirePermission('product:deactivate'),
  catalogController.toggleProductActive
);
