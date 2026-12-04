import { withTransaction } from '../config/database.js';
import { hasPermission } from '../constants/rbac.js';
import { CategoryModel } from '../models/Category.js';
import { ProductAttrs, ProductModel } from '../models/Product.js';
import { StockMovementModel } from '../models/StockMovement.js';
import { createTenantRepo } from '../repositories/tenantRepository.js';
import { AuthContext, TenantContext } from '../types/express.d.js';
import { Errors } from '../utils/errors.js';
import { makeId } from '../utils/id.js';
import { recordAuditEvent } from './auditService.js';

const categoryRepo = createTenantRepo(CategoryModel);
const productRepo = createTenantRepo(ProductModel);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listCategories(shopId: string) {
  const items = await categoryRepo.findMany(shopId, {}, { name: 1 });
  return items.map((c) => (c as unknown as { toJSON: () => unknown }).toJSON());
}

export async function saveCategory(
  tenant: TenantContext,
  payload: { name: string; description?: string },
  id?: string
) {
  const trimmed = payload.name.trim();
  const nameLower = trimmed.toLowerCase();
  const dup = await categoryRepo.findOne(tenant.shopId, {
    nameLower,
    ...(id ? { _id: { $ne: id } } : {}),
  });
  if (dup) {
    throw Errors.conflict(`Category "${trimmed}" already exists in this shop.`);
  }

  if (id) {
    const updated = await categoryRepo.updateById(tenant.shopId, id, {
      $set: { name: trimmed, nameLower, description: payload.description?.trim() },
    });
    if (!updated) throw Errors.notFound('Category not found.');
    return (updated as unknown as { toJSON: () => unknown }).toJSON();
  }

  const created = await categoryRepo.create(tenant.shopId, {
    _id: makeId('cat'),
    name: trimmed,
    nameLower,
    description: payload.description?.trim(),
  });
  return (created as unknown as { toJSON: () => unknown }).toJSON();
}

export async function listProducts(
  shopId: string,
  query: { q?: string; categoryId?: string; status?: 'active' | 'inactive' | 'all'; page?: number; limit?: number }
) {
  const filter: Record<string, unknown> = {};
  if (query.status === 'active') filter.active = true;
  if (query.status === 'inactive') filter.active = false;
  if (query.categoryId && query.categoryId !== 'all') filter.categoryId = query.categoryId;

  if (query.q && query.q.trim()) {
    const rx = new RegExp(escapeRegex(query.q.trim()), 'i');
    filter.$or = [{ name: rx }, { productCode: rx }, { barcode: rx }];
  }

  const result = await productRepo.findPaginated(
    shopId,
    filter,
    { name: 1 },
    { page: query.page, limit: query.limit }
  );

  return {
    ...result,
    items: result.items.map((p) => (p as unknown as { toJSON: () => unknown }).toJSON()),
  };
}

export async function findProductByBarcode(shopId: string, code: string) {
  const trimmed = code.trim();
  const product = await productRepo.findOne(shopId, {
    active: true,
    $or: [{ barcode: trimmed }, { productCodeLower: trimmed.toLowerCase() }],
  });
  if (!product) {
    throw Errors.notFound(`No active product matches barcode or SKU "${trimmed}".`);
  }
  return (product as unknown as { toJSON: () => unknown }).toJSON();
}

export async function getProductById(
  tenant: TenantContext,
  auth: AuthContext,
  productId: string,
  correlationId?: string
) {
  const product = await productRepo.findById(tenant.shopId, productId);
  if (!product) {
    await recordAuditEvent({
      shopId: tenant.shopId,
      correlationId,
      actorId: auth.userId,
      actorName: auth.name,
      actorRole: tenant.role,
      action: 'security:tenant_isolation_blocked',
      entityType: 'Product',
      entityRef: productId,
      summary: `Blocked lookup for product "${productId}" not belonging to shop ${tenant.shopId}`,
      outcome: 'denied',
    });
    throw Errors.notFound('Product not found.');
  }
  return (product as unknown as { toJSON: () => unknown }).toJSON();
}

export async function createProduct(
  tenant: TenantContext,
  auth: AuthContext,
  payload: Omit<ProductAttrs, '_id' | 'shopId' | 'productCodeLower' | 'updatedAt'>,
  correlationId?: string
) {
  const codeTrimmed = payload.productCode.trim();
  const codeLower = codeTrimmed.toLowerCase();

  const dup = await productRepo.findOne(tenant.shopId, { productCodeLower: codeLower });
  if (dup) {
    throw Errors.conflict(`Product ID "${codeTrimmed}" already exists in this shop.`);
  }

  const category = await categoryRepo.findById(tenant.shopId, payload.categoryId);
  if (!category) {
    throw Errors.validation('Selected category does not exist in this shop.');
  }

  const now = new Date();
  const productId = makeId('prd');

  const created = await withTransaction(async (session) => {
    const [prod] = await ProductModel.create(
      [
        {
          _id: productId,
          shopId: tenant.shopId,
          productCode: codeTrimmed,
          productCodeLower: codeLower,
          barcode: (payload.barcode || '').trim(),
          name: payload.name.trim(),
          categoryId: payload.categoryId,
          unit: payload.unit.trim(),
          sellingPrice: payload.sellingPrice,
          costPrice: payload.costPrice,
          taxSlab: payload.taxSlab,
          stockQty: payload.stockQty,
          lowStockThreshold: payload.lowStockThreshold,
          active: payload.active ?? true,
          updatedAt: now,
        },
      ],
      { session }
    );

    if (payload.stockQty > 0) {
      await StockMovementModel.create(
        [
          {
            _id: makeId('sm'),
            shopId: tenant.shopId,
            productId,
            productNameSnapshot: prod.name,
            type: 'opening_stock',
            qtyDelta: payload.stockQty,
            beforeQty: 0,
            afterQty: payload.stockQty,
            referenceType: 'system',
            referenceId: prod.productCode,
            reason: 'Opening stock on product creation',
            actorId: auth.userId,
            actorName: auth.name,
            occurredAt: now,
          },
        ],
        { session }
      );
    }

    await recordAuditEvent(
      {
        shopId: tenant.shopId,
        correlationId,
        actorId: auth.userId,
        actorName: auth.name,
        actorRole: tenant.role,
        action: 'product:create',
        entityType: 'Product',
        entityRef: prod.productCode,
        summary: `Created product ${prod.name} at ₹${prod.sellingPrice}`,
        outcome: 'success',
      },
      session
    );

    return prod;
  });

  return created.toJSON();
}

export async function updateProduct(
  tenant: TenantContext,
  auth: AuthContext,
  productId: string,
  payload: Partial<Omit<ProductAttrs, '_id' | 'shopId' | 'productCodeLower' | 'updatedAt'>>,
  correlationId?: string
) {
  const existing = await productRepo.findById(tenant.shopId, productId);
  if (!existing) {
    throw Errors.notFound('Product not found.');
  }

  const priceChanged =
    payload.sellingPrice !== undefined && payload.sellingPrice !== existing.sellingPrice;
  const taxChanged = payload.taxSlab !== undefined && payload.taxSlab !== existing.taxSlab;

  if ((priceChanged || taxChanged) && !hasPermission(tenant.role, 'product:price_edit')) {
    await recordAuditEvent({
      shopId: tenant.shopId,
      correlationId,
      actorId: auth.userId,
      actorName: auth.name,
      actorRole: tenant.role,
      action: 'denied:product:price_edit',
      entityType: 'Product',
      entityRef: existing.productCode,
      summary: `${auth.name} (${tenant.role}) attempted unauthorized price/tax edit on ${existing.name}`,
      outcome: 'denied',
    });
    throw Errors.forbidden('Unauthorized: only Owners or Managers can modify product prices or tax slabs.');
  }

  if (payload.productCode !== undefined) {
    const nextLower = payload.productCode.trim().toLowerCase();
    const dup = await productRepo.findOne(tenant.shopId, {
      productCodeLower: nextLower,
      _id: { $ne: productId },
    });
    if (dup) {
      throw Errors.conflict(`Product ID "${payload.productCode.trim()}" already exists in this shop.`);
    }
  }

  if (payload.categoryId !== undefined) {
    const category = await categoryRepo.findById(tenant.shopId, payload.categoryId);
    if (!category) {
      throw Errors.validation('Selected category does not exist in this shop.');
    }
  }

  const updates: Record<string, unknown> = {
    updatedAt: new Date(),
  };
  if (payload.productCode !== undefined) {
    updates.productCode = payload.productCode.trim();
    updates.productCodeLower = payload.productCode.trim().toLowerCase();
  }
  if (payload.barcode !== undefined) updates.barcode = payload.barcode.trim();
  if (payload.name !== undefined) updates.name = payload.name.trim();
  if (payload.categoryId !== undefined) updates.categoryId = payload.categoryId;
  if (payload.unit !== undefined) updates.unit = payload.unit.trim();
  if (payload.sellingPrice !== undefined) updates.sellingPrice = payload.sellingPrice;
  if (payload.costPrice !== undefined) updates.costPrice = payload.costPrice;
  if (payload.taxSlab !== undefined) updates.taxSlab = payload.taxSlab;
  if (payload.lowStockThreshold !== undefined) updates.lowStockThreshold = payload.lowStockThreshold;
  if (payload.active !== undefined) updates.active = payload.active;

  const updated = await productRepo.updateById(tenant.shopId, productId, { $set: updates });
  if (!updated) throw Errors.notFound('Product not found.');

  if (priceChanged || taxChanged) {
    await recordAuditEvent({
      shopId: tenant.shopId,
      correlationId,
      actorId: auth.userId,
      actorName: auth.name,
      actorRole: tenant.role,
      action: 'product:price_tax_update',
      entityType: 'Product',
      entityRef: updated.productCode,
      summary: `Updated price/tax for ${updated.name}`,
      beforeValue: `₹${existing.sellingPrice} (${existing.taxSlab}% GST)`,
      afterValue: `₹${updated.sellingPrice} (${updated.taxSlab}% GST)`,
      outcome: 'success',
    });
  }

  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}

export async function toggleProductActive(
  tenant: TenantContext,
  auth: AuthContext,
  productId: string,
  correlationId?: string
) {
  const existing = await productRepo.findById(tenant.shopId, productId);
  if (!existing) throw Errors.notFound('Product not found.');

  const nextActive = !existing.active;
  const updated = await productRepo.updateById(tenant.shopId, productId, {
    $set: { active: nextActive, updatedAt: new Date() },
  });

  await recordAuditEvent({
    shopId: tenant.shopId,
    correlationId,
    actorId: auth.userId,
    actorName: auth.name,
    actorRole: tenant.role,
    action: nextActive ? 'product:reactivate' : 'product:deactivate',
    entityType: 'Product',
    entityRef: existing.productCode,
    summary: `${nextActive ? 'Reactivated' : 'Deactivated'} ${existing.name}`,
    beforeValue: existing.active ? 'active' : 'inactive',
    afterValue: nextActive ? 'active' : 'inactive',
    outcome: 'success',
  });

  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}
