import { Router } from 'express';
import * as inventoryController from '../controllers/inventoryController.js';
import { authenticate, requireActiveSubscription, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { adjustStockSchema, stockMovementsQuerySchema } from '../validators/catalogInventoryValidators.js';

const router = Router();
router.use(authenticate());

router.get('/alerts', requirePermission('stock:read'), inventoryController.listAlerts);
router.get(
  '/movements',
  requirePermission('stock:read'),
  validate({ query: stockMovementsQuerySchema }),
  inventoryController.listMovements
);
router.post(
  '/adjust',
  requireActiveSubscription,
  requirePermission('stock:adjust'),
  validate({ body: adjustStockSchema }),
  inventoryController.adjustStock
);

export default router;
