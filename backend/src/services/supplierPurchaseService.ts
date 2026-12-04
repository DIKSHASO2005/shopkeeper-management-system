import { withTransaction } from '../config/database.js';
import { ProductModel } from '../models/Product.js';
import { PurchaseLineAttrs, PurchaseModel } from '../models/Purchase.js';
import { StockMovementModel } from '../models/StockMovement.js';
import { SupplierAttrs, SupplierModel } from '../models/Supplier.js';
import { createTenantRepo } from '../repositories/tenantRepository.js';
import { AuthContext, TenantContext } from '../types/express.d.js';
import { Errors } from '../utils/errors.js';
import { makeId } from '../utils/id.js';
import { round2 } from '../utils/math.js';
import { recordAuditEvent } from './auditService.js';
import { enqueueOutboxEvent } from './outboxService.js';

const supplierRepo = createTenantRepo(SupplierModel);
const purchaseRepo = createTenantRepo(PurchaseModel);
const productRepo = createTenantRepo(ProductModel);

export async function listSuppliers(shopId: string) {
  const items = await supplierRepo.findMany(shopId, {}, { name: 1 });
  return items.map((s) => (s as unknown as { toJSON: () => unknown }).toJSON());
}

export async function createSupplier(
  shopId: string,
  payload: Omit<SupplierAttrs, '_id' | 'shopId'>
) {
  const created = await supplierRepo.create(shopId, {
    _id: makeId('sup'),
    ...payload,
    name: payload.name.trim(),
    contactName: payload.contactName.trim(),
    phone: payload.phone.trim(),
  });
  return (created as unknown as { toJSON: () => unknown }).toJSON();
}

export async function updateSupplier(
  shopId: string,
  supplierId: string,
  payload: Partial<Omit<SupplierAttrs, '_id' | 'shopId'>>
) {
  const updated = await supplierRepo.updateById(shopId, supplierId, { $set: payload });
  if (!updated) throw Errors.notFound('Supplier not found.');
  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}

export async function toggleSupplierActive(shopId: string, supplierId: string) {
  const existing = await supplierRepo.findById(shopId, supplierId);
  if (!existing) throw Errors.notFound('Supplier not found.');
  const updated = await supplierRepo.updateById(shopId, supplierId, {
    $set: { active: !existing.active },
  });
  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}

export async function listPurchases(
  shopId: string,
  query: { status?: 'draft' | 'received' | 'cancelled' | 'all'; page?: number; limit?: number }
) {
  const filter: Record<string, unknown> = {};
  if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }
  const result = await purchaseRepo.findPaginated(
    shopId,
    filter,
    { createdAt: -1 },
    { page: query.page, limit: query.limit }
  );
  return {
    ...result,
    items: result.items.map((p) => (p as unknown as { toJSON: () => unknown }).toJSON()),
  };
}

export async function createPurchase(
  tenant: TenantContext,
  auth: AuthContext,
  payload: {
    supplierId: string;
    lines: { productId: string; orderedQty: number; unitCost: number }[];
    notes?: string;
  }
) {
  const supplier = await supplierRepo.findById(tenant.shopId, payload.supplierId);
  if (!supplier) throw Errors.notFound('Supplier not found.');

  const purchaseLines: PurchaseLineAttrs[] = [];
  let totalCost = 0;

  for (const line of payload.lines) {
    const product = await productRepo.findById(tenant.shopId, line.productId);
    if (!product) throw Errors.notFound('One or more products were not found in this shop.');
    totalCost = round2(totalCost + line.orderedQty * line.unitCost);
    purchaseLines.push({
      productId: product._id,
      productNameSnapshot: product.name,
      orderedQty: line.orderedQty,
      receivedQty: 0,
      unitCost: line.unitCost,
    });
  }

  // FR-PUR-02: Draft purchase never modifies stock
  const yearTag = new Date().getFullYear().toString().slice(-2);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    const existingPurchases = await PurchaseModel.find({ shopId: tenant.shopId })
      .select('purchaseNo')
      .lean()
      .exec();
    let maxSeq = 0;
    for (const p of existingPurchases) {
      const m = /-(\d+)$/.exec(p.purchaseNo);
      if (m) {
        const n = Number(m[1]);
        if (n > maxSeq) maxSeq = n;
      }
    }
    const nextSeq = maxSeq + 1 + attempt;
    const purchaseNo = `PO-${yearTag}-${String(nextSeq).padStart(3, '0')}`;

    try {
      const created = await purchaseRepo.create(tenant.shopId, {
        _id: makeId('pur'),
        purchaseNo,
        supplierId: supplier._id,
        supplierNameSnapshot: supplier.name,
        lines: purchaseLines,
        totalCost,
        status: 'draft',
        notes: payload.notes?.trim(),
        createdAt: new Date(),
        actorName: auth.name,
      });

      return (created as unknown as { toJSON: () => unknown }).toJSON();
    } catch (err) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function receivePurchase(
  tenant: TenantContext,
  auth: AuthContext,
  purchaseId: string,
  receivedLines: { productId: string; receivedQty: number }[],
  correlationId?: string
) {
  return withTransaction(async (session) => {
    const po = await PurchaseModel.findOne({ _id: purchaseId, shopId: tenant.shopId })
      .session(session)
      .exec();
    if (!po) throw Errors.notFound('Purchase record not found.');
    if (po.status !== 'draft') {
      throw Errors.conflict(`Purchase ${po.purchaseNo} is already ${po.status}. Duplicate receipt blocked.`);
    }

    const now = new Date();
    let finalTotalCost = 0;
    const updatedLines: PurchaseLineAttrs[] = po.lines.map((line) => {
      const match = receivedLines.find((r) => r.productId === line.productId);
      const qty = Math.max(0, Math.floor(match ? match.receivedQty : line.orderedQty));
      finalTotalCost = round2(finalTotalCost + qty * line.unitCost);
      return {
        productId: line.productId,
        productNameSnapshot: line.productNameSnapshot,
        orderedQty: line.orderedQty,
        receivedQty: qty,
        unitCost: line.unitCost,
      };
    });

    for (const recLine of updatedLines) {
      if (recLine.receivedQty <= 0) continue;
      const product = await ProductModel.findOne({
        _id: recLine.productId,
        shopId: tenant.shopId,
      })
        .session(session)
        .exec();
      if (!product) {
        throw Errors.notFound(`Product ${recLine.productNameSnapshot} no longer exists.`);
      }

      const beforeQty = product.stockQty;
      const afterQty = beforeQty + recLine.receivedQty;

      await ProductModel.updateOne(
        { _id: product._id, shopId: tenant.shopId },
        { $set: { stockQty: afterQty, costPrice: recLine.unitCost, updatedAt: now } },
        { session }
      ).exec();

      await StockMovementModel.create(
        [
          {
            _id: makeId('sm'),
            shopId: tenant.shopId,
            productId: product._id,
            productNameSnapshot: product.name,
            type: 'purchase_receipt',
            qtyDelta: recLine.receivedQty,
            beforeQty,
            afterQty,
            referenceType: 'purchase',
            referenceId: po.purchaseNo,
            reason: `Received from ${po.supplierNameSnapshot}`,
            actorId: auth.userId,
            actorName: auth.name,
            occurredAt: now,
          },
        ],
        { session }
      );
    }

    const receivedPo = await PurchaseModel.findOneAndUpdate(
      { _id: po._id, shopId: tenant.shopId, status: 'draft' },
      {
        $set: {
          lines: updatedLines,
          totalCost: finalTotalCost,
          status: 'received',
          receivedAt: now,
        },
      },
      { new: true, session }
    ).exec();

    if (!receivedPo) {
      throw Errors.conflict(`Purchase ${po.purchaseNo} was already processed.`);
    }

    await recordAuditEvent(
      {
        shopId: tenant.shopId,
        correlationId,
        actorId: auth.userId,
        actorName: auth.name,
        actorRole: tenant.role,
        action: 'purchase:receive',
        entityType: 'Purchase',
        entityRef: po.purchaseNo,
        summary: `Confirmed purchase receipt ${po.purchaseNo} from ${po.supplierNameSnapshot} (₹${finalTotalCost.toFixed(2)})`,
        outcome: 'success',
      },
      session
    );

    await enqueueOutboxEvent(
      {
        shopId: tenant.shopId,
        correlationId,
        eventType: 'PurchaseReceived',
        entityType: 'Purchase',
        entityId: receivedPo._id,
        dedupeKey: `purchase_received:${receivedPo._id}`,
        payload: { purchaseNo: receivedPo.purchaseNo, totalCost: finalTotalCost },
      },
      session
    );

    return receivedPo.toJSON();
  });
}

export async function cancelPurchase(shopId: string, purchaseId: string) {
  const po = await purchaseRepo.findById(shopId, purchaseId);
  if (!po) throw Errors.notFound('Purchase not found.');
  if (po.status !== 'draft') {
    throw Errors.conflict('Only draft purchases can be cancelled.');
  }
  const updated = await purchaseRepo.updateById(shopId, purchaseId, {
    $set: { status: 'cancelled' },
  });
  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}
