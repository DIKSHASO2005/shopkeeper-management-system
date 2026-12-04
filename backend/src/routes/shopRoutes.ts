import { Router } from 'express';
import * as shopController from '../controllers/shopController.js';
import { authenticate, requireAnyPermission, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  updateSettingsSchema,
  updateSubscriptionSchema,
} from '../validators/shopStaffValidators.js';

export const settingsRouter = Router();
settingsRouter.use(authenticate());
settingsRouter.get('/', requirePermission('settings:manage'), shopController.getSettings);
settingsRouter.patch(
  '/',
  requirePermission('settings:manage'),
  validate({ body: updateSettingsSchema }),
  shopController.updateSettings
);

export const subscriptionRouter = Router();
subscriptionRouter.use(authenticate());
subscriptionRouter.get(
  '/',
  requireAnyPermission(['settings:manage', 'dashboard:view']),
  shopController.getSubscription
);
subscriptionRouter.patch(
  '/',
  requirePermission('settings:manage'),
  validate({ body: updateSubscriptionSchema }),
  shopController.updateSubscription
);

export const backupsRouter = Router();
backupsRouter.use(authenticate());
backupsRouter.get('/', requirePermission('backup:manage'), shopController.listBackups);
backupsRouter.post('/', requirePermission('backup:manage'), shopController.createBackup);
backupsRouter.post('/:id/verify-restore', requirePermission('backup:manage'), shopController.verifyRestore);
backupsRouter.get('/:id/download', requirePermission('backup:manage'), shopController.downloadBackup);
