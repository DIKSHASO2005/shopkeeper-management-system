import { Permission, Role } from '../constants/domain.js';
import { ShopDocument } from '../models/Shop.js';
import { SubscriptionDocument } from '../models/Subscription.js';

export interface AuthContext {
  userId: string;
  sessionId: string;
  name: string;
  email: string;
  phone: string;
  sessionLocked: boolean;
  sessionExpiresAt: Date;
}

export interface TenantContext {
  shopId: string;
  membershipId: string;
  role: Role;
  permissions: Permission[];
  shop: ShopDocument;
  subscription: SubscriptionDocument | null;
}

declare global {
  namespace Express {
    interface Request {
      correlationId: string;
      auth?: AuthContext;
      tenant?: TenantContext;
    }
  }
}
