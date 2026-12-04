import { Router } from 'express';
import * as spController from '../controllers/supplierPurchaseController.js';
import {
  authenticate,
  requireActiveSubscription,
  requireAnyPermission,
  requirePermission,
} from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  createPurchaseSchema,
  purchaseQuerySchema,
  receivePurchaseSchema,
  saveSupplierSchema,
  updateSupplierSchema,
} from '../validators/catalogInventoryValidators.js';

export const suppliersRouter = Router();
suppliersRouter.use(authenticate());
suppliersRouter.get(
  '/',
  requireAnyPermission(['supplier:manage', 'purchase:create']),
  spController.listSuppliers
);
suppliersRouter.post(
  '/',
  requireActiveSubscription,
  requirePermission('supplier:manage'),
  validate({ body: saveSupplierSchema }),
  spController.createSupplier
);
suppliersRouter.patch(
  '/:id',
  requireActiveSubscription,
  requirePermission('supplier:manage'),
  validate({ body: updateSupplierSchema }),
  spController.updateSupplier
);
suppliersRouter.patch(
  '/:id/toggle-active',
  requireActiveSubscription,
  requirePermission('supplier:manage'),
  spController.toggleSupplierActive
);

export const purchasesRouter = Router();
purchasesRouter.use(authenticate());
purchasesRouter.get(
  '/',
  requirePermission('purchase:create'),
  validate({ query: purchaseQuerySchema }),
  spController.listPurchases
);
purchasesRouter.post(
  '/',
  requireActiveSubscription,
  requirePermission('purchase:create'),
  validate({ body: createPurchaseSchema }),
  spController.createPurchase
);
purchasesRouter.post(
  '/:id/receive',
  requireActiveSubscription,
  requirePermission('purchase:receive'),
  validate({ body: receivePurchaseSchema }),
  spController.receivePurchase
);
purchasesRouter.post(
  '/:id/cancel',
  requireActiveSubscription,
  requirePermission('purchase:create'),
  spController.cancelPurchase
);
