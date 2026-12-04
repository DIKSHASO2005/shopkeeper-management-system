import { Router } from 'express';
import * as customerController from '../controllers/customerController.js';
import { authenticate, requireActiveSubscription, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  createCustomerSchema,
  customerQuerySchema,
  repaymentSchema,
  updateCustomerSchema,
} from '../validators/billingCustomerValidators.js';

const router = Router();
router.use(authenticate());

router.get(
  '/',
  requirePermission('customer:read'),
  validate({ query: customerQuerySchema }),
  customerController.listCustomers
);
router.post(
  '/',
  requireActiveSubscription,
  requirePermission('customer:create'),
  validate({ body: createCustomerSchema }),
  customerController.createCustomer
);
router.patch(
  '/:id',
  requireActiveSubscription,
  requirePermission('customer:update'),
  validate({ body: updateCustomerSchema }),
  customerController.updateCustomer
);
router.patch(
  '/:id/toggle-active',
  requireActiveSubscription,
  requirePermission('customer:deactivate'),
  customerController.toggleCustomerActive
);
router.get('/:id/ledger', requirePermission('customer:read'), customerController.getCustomerLedger);
router.post(
  '/:id/repayments',
  requireActiveSubscription,
  requirePermission('credit:repay'),
  validate({ body: repaymentSchema }),
  customerController.recordRepayment
);

export default router;
