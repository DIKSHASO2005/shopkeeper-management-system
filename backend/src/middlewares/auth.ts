import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { Permission } from '../constants/domain.js';
import { hasPermission, ROLE_PERMISSIONS } from '../constants/rbac.js';
import { MembershipModel } from '../models/Membership.js';
import { SessionModel } from '../models/Session.js';
import { ShopModel } from '../models/Shop.js';
import { SubscriptionModel } from '../models/Subscription.js';
import { UserModel } from '../models/User.js';
import { recordAuditEvent } from '../services/auditService.js';
import { Errors } from '../utils/errors.js';

export interface AccessTokenPayload {
  sub: string; // userId
  sid: string; // sessionId
  shopId: string;
}

export function authenticate(options: { allowLocked?: boolean } = {}) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const authHeader = req.header('authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw Errors.unauthorized('Authentication required. Please sign in.');
      }

      const token = authHeader.slice(7).trim();
      let payload: AccessTokenPayload;
      try {
        payload = jwt.verify(token, getEnv().JWT_ACCESS_SECRET) as AccessTokenPayload;
      } catch {
        throw Errors.sessionExpired('Your session has expired or token is invalid. Please sign in.');
      }

      const session = await SessionModel.findById(payload.sid).exec();
      if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
        throw Errors.sessionExpired('Your session has expired. Please re-authenticate to continue.');
      }
      if (session.locked && !options.allowLocked) {
        throw Errors.sessionExpired('Your counter session is locked. Please unlock to continue.');
      }

      const user = await UserModel.findById(session.userId).exec();
      if (!user || user.status !== 'active') {
        throw Errors.unauthorized('User account is inactive or unavailable.');
      }

      // Resolve tenant membership purely from server-side DB records (never trust client shopId)
      const membership = await MembershipModel.findOne({
        userId: user._id,
        shopId: session.shopId,
        status: 'active',
      }).exec();
      if (!membership) {
        throw Errors.forbidden('No active shop membership found for this account.');
      }

      const [shop, subscription] = await Promise.all([
        ShopModel.findById(membership.shopId).exec(),
        SubscriptionModel.findOne({ shopId: membership.shopId }).exec(),
      ]);
      if (!shop || shop.status !== 'active') {
        throw Errors.forbidden('Shop account is suspended or closed.');
      }

      req.auth = {
        userId: user._id,
        sessionId: session._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        sessionLocked: session.locked,
        sessionExpiresAt: session.expiresAt,
      };

      req.tenant = {
        shopId: shop._id,
        membershipId: membership._id,
        role: membership.role,
        permissions: ROLE_PERMISSIONS[membership.role],
        shop,
        subscription,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requirePermission(perm: Permission) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.tenant) {
        throw Errors.unauthorized();
      }
      if (!hasPermission(req.tenant.role, perm)) {
        await recordAuditEvent({
          shopId: req.tenant.shopId,
          correlationId: req.correlationId,
          actorId: req.auth.userId,
          actorName: req.auth.name,
          actorRole: req.tenant.role,
          action: `denied:${perm}`,
          entityType: 'Authorization',
          entityRef: perm,
          summary: `${req.auth.name} (${req.tenant.role}) attempted restricted action ${perm}`,
          outcome: 'denied',
        });
        throw Errors.forbidden(
          `Access denied: your role (${req.tenant.role}) does not have permission (${perm}).`
        );
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAnyPermission(perms: Permission[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.auth || !req.tenant) {
        throw Errors.unauthorized();
      }
      const allowed = perms.some((p) => hasPermission(req.tenant!.role, p));
      if (!allowed) {
        await recordAuditEvent({
          shopId: req.tenant.shopId,
          correlationId: req.correlationId,
          actorId: req.auth.userId,
          actorName: req.auth.name,
          actorRole: req.tenant.role,
          action: `denied:${perms.join('|')}`,
          entityType: 'Authorization',
          entityRef: perms.join(','),
          summary: `${req.auth.name} (${req.tenant.role}) attempted restricted action (${perms.join(', ')})`,
          outcome: 'denied',
        });
        throw Errors.forbidden(
          `Access denied: your role (${req.tenant.role}) lacks required permissions.`
        );
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireActiveSubscription(req: Request, _res: Response, next: NextFunction): void {
  if (!req.tenant) {
    next(Errors.unauthorized());
    return;
  }
  if (req.tenant.subscription && req.tenant.subscription.status === 'suspended') {
    next(
      Errors.forbidden(
        'Shop subscription is suspended. Please renew your plan in Settings to perform operations.',
        'SUBSCRIPTION_SUSPENDED'
      )
    );
    return;
  }
  next();
}
