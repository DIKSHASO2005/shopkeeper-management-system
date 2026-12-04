import { z } from 'zod';

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required.').max(120),
  phone: z.string().trim().min(10, 'Valid 10-digit mobile number is required.').max(20),
  address: z.string().trim().max(240).optional(),
  notes: z.string().trim().max(300).optional(),
  creditLimit: z.number().finite().min(0).optional().default(5000),
  active: z.boolean().optional().default(true),
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const customerQuerySchema = z.object({
  q: z.string().trim().optional(),
  active: z.enum(['true', 'false', 'all']).optional().default('all'),
});

export const repaymentSchema = z.object({
  amount: z.number().finite().positive('Repayment amount must be positive.'),
  method: z.enum(['cash', 'upi', 'card']),
  note: z.string().trim().max(240).optional(),
});

export const createInvoiceSchema = z.object({
  idempotencyKey: z.string().trim().min(6, 'Submission idempotency key is required.').max(100),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        qty: z.number().int('Quantities must be positive whole numbers.').min(1, 'Quantities must be positive whole numbers.'),
      })
    )
    .min(1, 'Cart is empty. Add at least one product before completing the bill.')
    .max(200),
  discountPercent: z.number().finite().min(0).max(100).default(0),
  paymentMethod: z.enum(['cash', 'upi', 'card', 'credit', 'partial']),
  cashOrDigitalPaidAmount: z.number().finite().min(0).default(0),
  customerId: z.string().trim().optional(),
});

export const invoiceQuerySchema = z.object({
  q: z.string().trim().optional(),
  status: z.enum(['all', 'paid', 'credit', 'voided']).optional().default('all'),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});

export const voidInvoiceSchema = z.object({
  reason: z.string().trim().min(2, 'A reversal reason is required to void an invoice.').max(300),
});

export const whatsappShareSchema = z.object({
  status: z.enum(['share_opened', 'share_cancelled']),
});
