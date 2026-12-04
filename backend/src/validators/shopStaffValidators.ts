import { z } from 'zod';

export const updateSettingsSchema = z
  .object({
    shopName: z.string().trim().min(1).max(120).optional(),
    tagline: z.string().trim().max(200).optional(),
    address: z.string().trim().max(300).optional(),
    city: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(20).optional(),
    gstin: z.string().trim().max(20).optional(),
    timezone: z.string().trim().min(2).max(60).optional(),
    currencySymbol: z.string().trim().min(1).max(5).optional(),
    invoicePrefix: z.string().trim().min(2).max(16).optional(),
    taxConfigured: z.boolean().optional(),
    taxMode: z.enum(['inclusive', 'exclusive']).optional(),
    printFormat: z.enum(['a4', 'thermal80']).optional(),
    allowGuestCashSales: z.boolean().optional(),
    allowAdvanceCredit: z.boolean().optional(),
    duplicatePhonePolicy: z.enum(['block', 'warn']).optional(),
    roleDiscountLimits: z
      .object({
        owner: z.number().min(0).max(100).optional(),
        manager: z.number().min(0).max(100).optional(),
        cashier: z.number().min(0).max(100).optional(),
        inventory: z.number().min(0).max(100).optional(),
      })
      .optional(),
  })
  .strict();

export const updateSubscriptionSchema = z.object({
  planCode: z.enum(['starter', 'growth', 'pro']),
  status: z.enum(['active', 'grace', 'suspended']).optional(),
});

export const inviteStaffSchema = z.object({
  name: z.string().trim().min(1, 'Staff name is required.').max(120),
  email: z.string().trim().email('Valid email is required.').max(160),
  phone: z.string().trim().max(20).optional().default(''),
  role: z.enum(['owner', 'manager', 'cashier', 'inventory']),
});

export const acceptInviteTokenSchema = z.object({
  token: z.string().trim().min(4),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
});

export const updateStaffRoleSchema = z.object({
  role: z.enum(['owner', 'manager', 'cashier', 'inventory']),
});

export const auditQuerySchema = z.object({
  action: z.string().trim().optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});

export const dashboardQuerySchema = z.object({
  range: z.enum(['today', '1', '7d', '7', '30d', '30', 'all']).optional().default('7d'),
});

export const reportDaysQuerySchema = z.object({
  days: z.enum(['1', '7', '30', 'all', 'today', '7d', '30d']).optional().default('30'),
});

export const reportExportQuerySchema = z.object({
  type: z.enum(['sales', 'payments', 'inventory', 'margin']).optional().default('sales'),
  days: z.enum(['1', '7', '30', 'all', 'today', '7d', '30d']).optional().default('30'),
});
