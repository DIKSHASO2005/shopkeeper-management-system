import { z } from 'zod';

export const saveCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required.').max(80),
  description: z.string().trim().max(200).optional(),
});

export const createProductSchema = z.object({
  productCode: z.string().trim().min(1, 'Product ID/SKU is required.').max(40),
  barcode: z.string().trim().max(64).optional().default(''),
  name: z.string().trim().min(1, 'Product name is required.').max(160),
  categoryId: z.string().trim().min(1, 'Category is required.'),
  unit: z.string().trim().min(1, 'Unit is required.').max(32),
  sellingPrice: z.number().finite().min(0, 'Selling price cannot be negative.'),
  costPrice: z.number().finite().min(0).optional(),
  taxSlab: z.union([z.literal(0), z.literal(5), z.literal(12), z.literal(18)]),
  stockQty: z.number().int().min(0, 'Stock quantity must be non-negative.'),
  lowStockThreshold: z.number().int().min(0, 'Low-stock threshold must be non-negative.'),
  active: z.boolean().optional().default(true),
});

export const updateProductSchema = createProductSchema.partial();

export const productQuerySchema = z.object({
  q: z.string().trim().optional(),
  categoryId: z.string().trim().optional(),
  status: z.enum(['active', 'inactive', 'all']).optional().default('all'),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});

export const adjustStockSchema = z.object({
  productId: z.string().trim().min(1),
  newQty: z.number().int('Adjusted stock quantity must be a whole number.').min(0, 'Stock cannot be negative.'),
  reason: z.string().trim().min(1, 'A reason is required for manual stock adjustments.').max(300),
});

export const stockMovementsQuerySchema = z.object({
  productId: z.string().trim().optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});

export const saveSupplierSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required.').max(140),
  contactName: z.string().trim().min(1, 'Contact name is required.').max(120),
  phone: z.string().trim().min(6, 'Supplier phone is required.').max(20),
  gstin: z.string().trim().max(20).optional(),
  address: z.string().trim().max(240).optional(),
  active: z.boolean().optional().default(true),
});

export const updateSupplierSchema = saveSupplierSchema.partial();

export const createPurchaseSchema = z.object({
  supplierId: z.string().trim().min(1),
  lines: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        orderedQty: z.number().int().min(1, 'Ordered quantity must be positive.'),
        unitCost: z.number().finite().min(0, 'Unit cost must be non-negative.'),
      })
    )
    .min(1, 'Add at least one product line to the purchase order.'),
  notes: z.string().trim().max(300).optional(),
});

export const receivePurchaseSchema = z.object({
  receivedLines: z.array(
    z.object({
      productId: z.string().trim().min(1),
      receivedQty: z.number().int().min(0),
    })
  ),
});

export const purchaseQuerySchema = z.object({
  status: z.enum(['draft', 'received', 'cancelled', 'all']).optional().default('all'),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});
