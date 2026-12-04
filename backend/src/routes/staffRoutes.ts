import { Router } from 'express';
import * as staffAuditController from '../controllers/staffAuditController.js';
import { authenticate, requireActiveSubscription, requirePermission } from '../middlewares/auth.js';
import { authRateLimiter } from '../middlewares/rateLimiter.js';
import { validate } from '../middlewares/validate.js';
import {
  acceptInviteTokenSchema,
  inviteStaffSchema,
  updateStaffRoleSchema,
} from '../validators/shopStaffValidators.js';

const router = Router();

// Public single-use token acceptance for invited staff
router.post(
  '/invitations/accept-token',
  authRateLimiter,
  validate({ body: acceptInviteTokenSchema }),
  staffAuditController.acceptInvitationByToken
);

router.use(authenticate());

router.get('/', requirePermission('staff:manage'), staffAuditController.listStaff);
router.post(
  '/invitations',
  requireActiveSubscription,
  requirePermission('staff:manage'),
  validate({ body: inviteStaffSchema }),
  staffAuditController.inviteStaff
);
router.post(
  '/invitations/:id/accept',
  requireActiveSubscription,
  requirePermission('staff:manage'),
  staffAuditController.acceptInvitation
);
router.patch(
  '/memberships/:id/role',
  requireActiveSubscription,
  requirePermission('staff:manage'),
  validate({ body: updateStaffRoleSchema }),
  staffAuditController.updateRole
);
router.patch(
  '/memberships/:id/toggle-status',
  requireActiveSubscription,
  requirePermission('staff:manage'),
  staffAuditController.toggleStatus
);

export default router;
