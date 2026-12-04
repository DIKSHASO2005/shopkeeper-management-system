import { Router } from 'express';
import * as billingController from '../controllers/billingController.js';
import { authenticate, requireActiveSubscription, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  createInvoiceSchema,
  invoiceQuerySchema,
  voidInvoiceSchema,
  whatsappShareSchema,
} from '../validators/billingCustomerValidators.js';

const router = Router();
router.use(authenticate());

router.get(
  '/',
  requirePermission('invoice:read'),
  validate({ query: invoiceQuerySchema }),
  billingController.listInvoices
);
router.get('/idempotency/:key', requirePermission('invoice:read'), billingController.getInvoiceByIdempotency);
router.get('/:id', requirePermission('invoice:read'), billingController.getInvoice);
router.get('/:id/pdf', requirePermission('invoice:read'), billingController.downloadInvoicePdf);
router.post(
  '/',
  requireActiveSubscription,
  requirePermission('invoice:create'),
  validate({ body: createInvoiceSchema }),
  billingController.createInvoice
);
router.post(
  '/:id/void',
  requireActiveSubscription,
  requirePermission('invoice:void'),
  validate({ body: voidInvoiceSchema }),
  billingController.voidInvoice
);
router.patch(
  '/:id/whatsapp-share',
  requirePermission('invoice:read'),
  validate({ body: whatsappShareSchema }),
  billingController.markWhatsAppShare
);

export default router;
