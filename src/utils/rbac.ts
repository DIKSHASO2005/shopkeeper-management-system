import { NavSection, Permission, Role } from '../types/domain';

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner / Admin',
  manager: 'Manager',
  cashier: 'Cashier',
  inventory: 'Inventory Staff',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: 'Full access to billing, pricing, stock, udhaar, reports, staff roles, backups, and shop settings.',
  manager: 'Manage catalogue, stock adjustments, purchases, billing, udhaar, and reports. Restricted from staff & subscription.',
  cashier: 'Fast POS billing, invoice lookup/printing, customer selection, and permitted discount/repayment tasks.',
  inventory: 'View catalogue, receive supplier purchases, and record stock adjustments with audit reason.',
};

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: [
    'dashboard:view',
    'invoice:create',
    'invoice:read',
    'invoice:void',
    'product:read',
    'product:create',
    'product:update',
    'product:price_edit',
    'product:deactivate',
    'category:manage',
    'customer:read',
    'customer:create',
    'customer:update',
    'customer:deactivate',
    'credit:issue',
    'credit:repay',
    'stock:read',
    'stock:adjust',
    'supplier:manage',
    'purchase:create',
    'purchase:receive',
    'reports:view',
    'reports:export',
    'staff:manage',
    'audit:view',
    'settings:manage',
    'backup:manage',
  ],
  manager: [
    'dashboard:view',
    'invoice:create',
    'invoice:read',
    'product:read',
    'product:create',
    'product:update',
    'product:price_edit',
    'product:deactivate',
    'category:manage',
    'customer:read',
    'customer:create',
    'customer:update',
    'credit:issue',
    'credit:repay',
    'stock:read',
    'stock:adjust',
    'supplier:manage',
    'purchase:create',
    'purchase:receive',
    'reports:view',
    'reports:export',
  ],
  cashier: [
    'dashboard:view',
    'invoice:create',
    'invoice:read',
    'product:read',
    'customer:read',
    'customer:create',
    'credit:issue',
    'credit:repay',
    'stock:read',
  ],
  inventory: [
    'dashboard:view',
    'product:read',
    'product:create',
    'stock:read',
    'stock:adjust',
    'supplier:manage',
    'purchase:create',
    'purchase:receive',
  ],
};

export function hasPermission(role: Role | undefined | null, perm: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(perm);
}

export const NAV_PERMISSION_MAP: Record<NavSection, Permission> = {
  dashboard: 'dashboard:view',
  pos: 'invoice:create',
  invoices: 'invoice:read',
  products: 'product:read',
  customers: 'customer:read',
  inventory: 'stock:read',
  purchases: 'purchase:create',
  reports: 'reports:view',
  staff: 'staff:manage',
  settings: 'settings:manage',
};

export function getPermittedNavSections(role: Role | undefined | null): NavSection[] {
  if (!role) return [];
  return (Object.keys(NAV_PERMISSION_MAP) as NavSection[]).filter((sec) =>
    hasPermission(role, NAV_PERMISSION_MAP[sec])
  );
}
