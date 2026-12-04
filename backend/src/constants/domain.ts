export type Role = 'owner' | 'manager' | 'cashier' | 'inventory';

export type Permission =
  | 'dashboard:view'
  | 'invoice:create'
  | 'invoice:read'
  | 'invoice:void'
  | 'product:read'
  | 'product:create'
  | 'product:update'
  | 'product:price_edit'
  | 'product:deactivate'
  | 'category:manage'
  | 'customer:read'
  | 'customer:create'
  | 'customer:update'
  | 'customer:deactivate'
  | 'credit:issue'
  | 'credit:repay'
  | 'stock:read'
  | 'stock:adjust'
  | 'supplier:manage'
  | 'purchase:create'
  | 'purchase:receive'
  | 'reports:view'
  | 'reports:export'
  | 'staff:manage'
  | 'audit:view'
  | 'settings:manage'
  | 'backup:manage';

export type TaxPolicyMode = 'inclusive' | 'exclusive';
export type TaxSlab = 0 | 5 | 12 | 18;
export type PrintFormat = 'a4' | 'thermal80';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'credit' | 'partial';
export type SubscriptionStatus = 'active' | 'grace' | 'suspended';
export type PlanCode = 'starter' | 'growth' | 'pro';

export const PLAN_CATALOG: Record<PlanCode, { planName: string; priceMonthlyInr: number }> = {
  starter: { planName: 'Starter Kirana Plan', priceMonthlyInr: 499 },
  growth: { planName: 'Growth Retail Plan', priceMonthlyInr: 999 },
  pro: { planName: 'Pro Multi-Staff Plan', priceMonthlyInr: 1999 },
};
