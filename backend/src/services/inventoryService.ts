import { withTransaction } from '../config/database.js';
import { ProductModel } from '../models/Product.js';
import { StockMovementModel } from '../models/StockMovement.js';
import { createTenantRepo } from '../repositories/tenantRepository.js';
import { AuthContext, TenantContext } from '../types/express.d.js';
import { Errors } from '../utils/errors.js';
import { makeId } from '../utils/id.js';
import { recordAuditEvent } from './auditService.js';
import { enqueueOutboxEvent } from './outboxService.js';

const movementRepo = createTenantRepo(StockMovementModel);

export async function listLowStockAlerts(shopId: string) {
  const products = await ProductModel.find({
    shopId,
    active: true,
    $expr: { $lte: ['$stockQty', '$lowStockThreshold'] },
  })
    .sort({ stockQty: 1, name: 1 })
    .exec();

  return products.map((p) => p.toJSON());
}

export async function listStockMovements(
  shopId: string,
  query: { productId?: string; page?: number; limit?: number }
) {
  const filter: Record<string, unknown> = {};
  if (query.productId) {
    filter.productId = query.productId;
  }
  const result = await movementRepo.findPaginated(
    shopId,
    filter,
    { occurredAt: -1 },
    { page: query.page, limit: query.limit }
  );
  return {
    ...result,
    items: result.items.map((m) => (m as unknown as { toJSON: () => unknown }).toJSON()),
  };
}

export async function adjustStock(
  tenant: TenantContext,
  auth: AuthContext,
  payload: { productId: string; newQty: number; reason: string },
  correlationId?: string
) {
  return withTransaction(async (session) => {
    const product = await ProductModel.findOne({
      _id: payload.productId,
      shopId: tenant.shopId,
    })
      .session(session)
      .exec();
    if (!product) {
      throw Errors.notFound('Product not found.');
    }

    const beforeQty = product.stockQty;
    const delta = payload.newQty - beforeQty;
    if (delta === 0) {
      throw Errors.validation('New quantity matches current stock.');
    }

    const now = new Date();
    const updatedProduct = await ProductModel.findOneAndUpdate(
      { _id: product._id, shopId: tenant.shopId },
      { $set: { stockQty: payload.newQty, updatedAt: now } },
      { new: true, session }
    ).exec();

    const refId = `ADJ-${Date.now().toString().slice(-4)}`;
    const [movement] = await StockMovementModel.create(
      [
        {
          _id: makeId('sm'),
          shopId: tenant.shopId,
          productId: product._id,
          productNameSnapshot: product.name,
          type: 'manual_adjustment',
          qtyDelta: delta,
          beforeQty,
          afterQty: payload.newQty,
          referenceType: 'adjustment',
          referenceId: refId,
          reason: payload.reason.trim(),
          actorId: auth.userId,
          actorName: auth.name,
          occurredAt: now,
        },
      ],
      { session }
    );

    await recordAuditEvent(
      {
        shopId: tenant.shopId,
        correlationId,
        actorId: auth.userId,
        actorName: auth.name,
        actorRole: tenant.role,
        action: 'stock:adjust',
        entityType: 'Product',
        entityRef: product.productCode,
        summary: `Adjusted ${product.name} (${delta > 0 ? `+${delta}` : delta} units)`,
        beforeValue: String(beforeQty),
        afterValue: String(payload.newQty),
        reason: payload.reason.trim(),
        outcome: 'success',
      },
      session
    );

    if (updatedProduct && updatedProduct.active && updatedProduct.stockQty <= updatedProduct.lowStockThreshold) {
      await enqueueOutboxEvent(
        {
          shopId: tenant.shopId,
          correlationId,
          eventType: 'StockThresholdReached',
          entityType: 'Product',
          entityId: updatedProduct._id,
          dedupeKey: `low_stock:${updatedProduct._id}:${updatedProduct.stockQty}`,
          payload: {
            productCode: updatedProduct.productCode,
            name: updatedProduct.name,
            stockQty: updatedProduct.stockQty,
            lowStockThreshold: updatedProduct.lowStockThreshold,
          },
        },
        session
      );
    }

    return {
      product: updatedProduct!.toJSON(),
      movement: movement.toJSON(),
    };
  });
}
