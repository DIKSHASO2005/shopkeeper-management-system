import { Router } from 'express';
import * as staffAuditController from '../controllers/staffAuditController.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { auditQuerySchema } from '../validators/shopStaffValidators.js';

const router = Router();
router.use(authenticate());

router.get(
  '/',
  requirePermission('audit:view'),
  validate({ query: auditQuerySchema }),
  staffAuditController.listAuditEvents
);

export default router;
