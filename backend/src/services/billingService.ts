import { withTransaction } from '../config/database.js';
import { PaymentMethod } from '../constants/domain.js';
import { hasPermission } from '../constants/rbac.js';
import { CreditLedgerEntryModel } from '../models/CreditLedgerEntry.js';
import { CustomerModel } from '../models/Customer.js';
import { InvoiceModel } from '../models/Invoice.js';
import { PaymentModel } from '../models/Payment.js';
import { ProductModel } from '../models/Product.js';
import { ShopModel } from '../models/Shop.js';
import { StockMovementModel } from '../models/StockMovement.js';
import { createTenantRepo } from '../repositories/tenantRepository.js';
import { AuthContext, TenantContext } from '../types/express.d.js';
import { Errors } from '../utils/errors.js';
import { makeId } from '../utils/id.js';
import { BillLineCalculationInput, computeBillTotals, round2 } from '../utils/math.js';
import { recordAuditEvent } from './auditService.js';
import { getCustomerBalanceFromLedger } from './customerService.js';
import { enqueueOutboxEvent } from './outboxService.js';

const invoiceRepo = createTenantRepo(InvoiceModel);

export interface CommitBillInput {
  idempotencyKey: string;
  items: { productId: string; qty: number }[];
  discountPercent: number;
  paymentMethod: PaymentMethod;
  cashOrDigitalPaidAmount: number;
  customerId?: string;
}

export async function listInvoices(
  shopId: string,
  query: { q?: string; status?: 'all' | 'paid' | 'credit' | 'voided'; page?: number; limit?: number }
) {
  const filter: Record<string, unknown> = {};
  if (query.status === 'paid') {
    filter.status = 'completed';
    filter.creditAmount = 0;
  } else if (query.status === 'credit') {
    filter.status = 'completed';
    filter.creditAmount = { $gt: 0 };
  } else if (query.status === 'voided') {
    filter.status = 'voided';
  }

  if (query.q && query.q.trim()) {
    const rx = new RegExp(query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { invoiceNo: rx },
      { customerNameSnapshot: rx },
      { customerPhoneSnapshot: rx },
    ];
  }

  const result = await invoiceRepo.findPaginated(
    shopId,
    filter,
    { createdAt: -1 },
    { page: query.page, limit: query.limit }
  );

  return {
    ...result,
    items: result.items.map((i) => (i as unknown as { toJSON: () => unknown }).toJSON()),
  };
}

export async function getInvoiceById(
  tenant: TenantContext,
  auth: AuthContext,
  invoiceId: string,
  correlationId?: string
) {
  const inv = await invoiceRepo.findById(tenant.shopId, invoiceId);
  if (!inv) {
    await recordAuditEvent({
      shopId: tenant.shopId,
      correlationId,
      actorId: auth.userId,
      actorName: auth.name,
      actorRole: tenant.role,
      action: 'security:tenant_isolation_blocked',
      entityType: 'Invoice',
      entityRef: invoiceId,
      summary: `Blocked lookup for invoice "${invoiceId}" not belonging to shop ${tenant.shopId}`,
      outcome: 'denied',
    });
    throw Errors.notFound('Invoice not found.');
  }
  return inv;
}

export async function getInvoiceByIdempotencyKey(shopId: string, idempotencyKey: string) {
  const inv = await invoiceRepo.findOne(shopId, { idempotencyKey });
  if (!inv) throw Errors.notFound('Invoice not found for this submission reference.');
  return (inv as unknown as { toJSON: () => unknown }).toJSON();
}

export async function commitBill(
  tenant: TenantContext,
  auth: AuthContext,
  input: CommitBillInput,
  correlationId?: string
) {
  // 1. Idempotency replay check (FR-BILL-10)
  const existingReplay = await invoiceRepo.findOne(tenant.shopId, {
    idempotencyKey: input.idempotencyKey,
  });
  if (existingReplay) {
    return {
      invoice: (existingReplay as unknown as { toJSON: () => unknown }).toJSON(),
      replayed: true,
    };
  }

  // 2. Tax configuration check (PRD §10)
  if (!tenant.shop.settings.taxConfigured) {
    throw Errors.validation(
      'Tax configuration is incomplete. Please configure GST settings in Shop Settings before billing.',
      undefined,
      'TAX_NOT_CONFIGURED'
    );
  }

  // 3. Discount boundary check (FR-BILL-05)
  const maxDiscount = tenant.shop.settings.roleDiscountLimits[tenant.role] ?? 0;
  if (input.discountPercent < 0 || input.discountPercent > maxDiscount) {
    await recordAuditEvent({
      shopId: tenant.shopId,
      correlationId,
      actorId: auth.userId,
      actorName: auth.name,
      actorRole: tenant.role,
      action: 'denied:billing:discount_limit',
      entityType: 'Invoice',
      entityRef: input.idempotencyKey,
      summary: `${auth.name} (${tenant.role}) attempted ${input.discountPercent}% discount above role limit ${maxDiscount}%`,
      outcome: 'denied',
    });
    throw Errors.forbidden(
      `Discount of ${input.discountPercent}% exceeds your role limit (${maxDiscount}%).`,
      'DISCOUNT_LIMIT_EXCEEDED'
    );
  }

  // Merge duplicate productIds in cart lines safely
  const mergedQty = new Map<string, number>();
  for (const item of input.items) {
    mergedQty.set(item.productId, (mergedQty.get(item.productId) || 0) + item.qty);
  }
  const normalizedItems = Array.from(mergedQty.entries()).map(([productId, qty]) => ({
    productId,
    qty,
  }));

  try {
    const invoiceDoc = await withTransaction(async (session) => {
      // Double-check idempotency inside transaction
      const txExisting = await InvoiceModel.findOne({
        shopId: tenant.shopId,
        idempotencyKey: input.idempotencyKey,
      })
        .session(session)
        .exec();
      if (txExisting) {
        return txExisting;
      }

      // Atomically allocate sequential invoice number on the shop document
      const shopAfterSeq = await ShopModel.findOneAndUpdate(
        { _id: tenant.shopId, status: 'active' },
        { $inc: { 'settings.nextInvoiceSeq': 1 } },
        { new: false, session } // returns seq BEFORE increment
      ).exec();
      if (!shopAfterSeq) {
        throw Errors.forbidden('Shop account unavailable.');
      }

      const seq = shopAfterSeq.settings.nextInvoiceSeq;
      const invoiceNo = `${shopAfterSeq.settings.invoicePrefix}-${seq}`;
      const invoiceId = makeId('inv');
      const now = new Date();

      // Revalidate products and atomically decrement stock (prevents concurrent overselling)
      const calcInputs: BillLineCalculationInput[] = [];
      const stockMovementDocs: Record<string, unknown>[] = [];

      for (const item of normalizedItems) {
        const product = await ProductModel.findOne({
          _id: item.productId,
          shopId: tenant.shopId,
        })
          .session(session)
          .exec();

        if (!product) {
          throw Errors.notFound('One or more products were not found in this shop.');
        }
        if (!product.active) {
          throw Errors.validation(`"${product.name}" is inactive and cannot be billed.`);
        }

        const updatedProduct = await ProductModel.findOneAndUpdate(
          {
            _id: product._id,
            shopId: tenant.shopId,
            active: true,
            stockQty: { $gte: item.qty },
          },
          { $inc: { stockQty: -item.qty }, $set: { updatedAt: now } },
          { new: true, session }
        ).exec();

        if (!updatedProduct) {
          throw Errors.conflict(
            `Insufficient stock for "${product.name}". Available: ${product.stockQty} ${product.unit}.`
          );
        }

        calcInputs.push({
          productId: product._id,
          productCode: product.productCode,
          productName: product.name,
          unit: product.unit,
          sellingPrice: product.sellingPrice,
          taxSlab: product.taxSlab,
          qty: item.qty,
        });

        stockMovementDocs.push({
          _id: makeId('sm'),
          shopId: tenant.shopId,
          productId: product._id,
          productNameSnapshot: product.name,
          type: 'sale',
          qtyDelta: -item.qty,
          beforeQty: product.stockQty,
          afterQty: updatedProduct.stockQty,
          referenceType: 'invoice',
          referenceId: invoiceNo,
          actorId: auth.userId,
          actorName: auth.name,
          occurredAt: now,
        });
      }

      // Authoritative server-side totals recalculation
      const totals = computeBillTotals(
        calcInputs,
        input.discountPercent,
        shopAfterSeq.settings.taxMode
      );

      let paidAmount = totals.grandTotal;
      let creditAmount = 0;

      if (input.paymentMethod === 'credit') {
        paidAmount = 0;
        creditAmount = totals.grandTotal;
      } else if (input.paymentMethod === 'partial') {
        const paid = round2(input.cashOrDigitalPaidAmount);
        if (paid <= 0 || paid >= totals.grandTotal) {
          throw Errors.validation(
            'For partial payment, paid amount must be greater than ₹0 and less than the grand total.'
          );
        }
        paidAmount = paid;
        creditAmount = round2(totals.grandTotal - paid);
      }

      if (creditAmount > 0 && !hasPermission(tenant.role, 'credit:issue')) {
        throw Errors.forbidden('Your role does not have permission to issue customer credit (udhaar).');
      }

      let selectedCustomer = null;
      if (input.customerId) {
        selectedCustomer = await CustomerModel.findOne({
          _id: input.customerId,
          shopId: tenant.shopId,
        })
          .session(session)
          .exec();
        if (!selectedCustomer) {
          throw Errors.notFound('Selected customer account not found.');
        }
        if (creditAmount > 0 && !selectedCustomer.active) {
          throw Errors.validation(
            `Customer "${selectedCustomer.name}" is deactivated and cannot be selected for new credit sales.`
          );
        }
      }

      if (creditAmount > 0 && !selectedCustomer) {
        throw Errors.validation(
          'A credit or partial-udhaar bill cannot be completed without selecting an active customer account.'
        );
      }

      if (creditAmount === 0 && !selectedCustomer && !shopAfterSeq.settings.allowGuestCashSales) {
        throw Errors.validation(
          'Guest cash sales are disabled in shop policy. Please select or create a customer.'
        );
      }

      const [createdInvoice] = await InvoiceModel.create(
        [
          {
            _id: invoiceId,
            shopId: tenant.shopId,
            invoiceNo,
            idempotencyKey: input.idempotencyKey,
            customerId: selectedCustomer?._id,
            customerNameSnapshot: selectedCustomer ? selectedCustomer.name : 'Walk-in Customer',
            customerPhoneSnapshot: selectedCustomer?.phone,
            lines: totals.lines.map((l, idx) => ({
              ...l,
              id: `${invoiceId}_line_${idx + 1}`,
              shopId: tenant.shopId,
              invoiceId,
            })),
            subtotal: totals.subtotal,
            discountPercent: input.discountPercent,
            discountAmount: totals.discountAmount,
            discountActorName: input.discountPercent > 0 ? auth.name : undefined,
            cgstAmount: totals.cgstAmount,
            sgstAmount: totals.sgstAmount,
            taxTotal: totals.taxTotal,
            taxModeSnapshot: shopAfterSeq.settings.taxMode,
            grandTotal: totals.grandTotal,
            paidAmount,
            creditAmount,
            paymentMethod: input.paymentMethod,
            status: 'completed',
            cashierId: auth.userId,
            cashierName: auth.name,
            createdAt: now,
            whatsappShareStatus: 'not_shared',
          },
        ],
        { session }
      );

      await StockMovementModel.insertMany(stockMovementDocs, { session });

      if (paidAmount > 0) {
        const payMethod: 'cash' | 'upi' | 'card' =
          input.paymentMethod === 'upi' || input.paymentMethod === 'card'
            ? input.paymentMethod
            : 'cash';
        await PaymentModel.create(
          [
            {
              _id: makeId('pay'),
              shopId: tenant.shopId,
              invoiceId,
              customerId: selectedCustomer?._id,
              method: payMethod,
              amount: paidAmount,
              kind: 'sale_payment',
              reference: `PAY-${seq}`,
              occurredAt: now,
              actorId: auth.userId,
              actorName: auth.name,
            },
          ],
          { session }
        );
      }

      if (creditAmount > 0 && selectedCustomer) {
        const currentBal = await getCustomerBalanceFromLedger(
          tenant.shopId,
          selectedCustomer._id,
          session
        );
        const resultingBalance = round2(currentBal + creditAmount);
        await CreditLedgerEntryModel.create(
          [
            {
              _id: makeId('cle'),
              shopId: tenant.shopId,
              customerId: selectedCustomer._id,
              invoiceId,
              reference: invoiceNo,
              type: 'credit_charge',
              amount: creditAmount,
              resultingBalance,
              note: `Credit portion from invoice ${invoiceNo}`,
              actorId: auth.userId,
              actorName: auth.name,
              occurredAt: now,
            },
          ],
          { session }
        );
      }

      if (input.discountPercent > 0) {
        await recordAuditEvent(
          {
            shopId: tenant.shopId,
            correlationId,
            actorId: auth.userId,
            actorName: auth.name,
            actorRole: tenant.role,
            action: 'billing:discount_applied',
            entityType: 'Invoice',
            entityRef: invoiceNo,
            summary: `Applied ${input.discountPercent}% discount (₹${totals.discountAmount.toFixed(2)}) on ${invoiceNo}`,
            outcome: 'success',
          },
          session
        );
      }

      await enqueueOutboxEvent(
        {
          shopId: tenant.shopId,
          correlationId,
          eventType: 'InvoiceCompleted',
          entityType: 'Invoice',
          entityId: invoiceId,
          dedupeKey: `invoice_completed:${invoiceId}`,
          payload: {
            invoiceNo,
            grandTotal: totals.grandTotal,
            productIds: normalizedItems.map((i) => i.productId),
          },
        },
        session
      );

      return createdInvoice;
    });

    return {
      invoice: invoiceDoc.toJSON(),
      replayed: false,
    };
  } catch (err) {
    // Handle concurrent identical idempotencyKey race
    const mongoErr = err as { code?: number; keyPattern?: Record<string, unknown> };
    if (mongoErr?.code === 11000 && mongoErr?.keyPattern?.idempotencyKey) {
      const winner = await invoiceRepo.findOne(tenant.shopId, {
        idempotencyKey: input.idempotencyKey,
      });
      if (winner) {
        return {
          invoice: (winner as unknown as { toJSON: () => unknown }).toJSON(),
          replayed: true,
        };
      }
    }
    throw err;
  }
}

export async function voidInvoice(
  tenant: TenantContext,
  auth: AuthContext,
  invoiceId: string,
  reason: string,
  correlationId?: string
) {
  return withTransaction(async (session) => {
    const inv = await InvoiceModel.findOne({ _id: invoiceId, shopId: tenant.shopId })
      .session(session)
      .exec();
    if (!inv) {
      throw Errors.notFound('Invoice not found.');
    }
    if (inv.status === 'voided') {
      throw Errors.conflict('Invoice is already voided.');
    }

    const now = new Date();

    // Aggregate quantities per productId on this invoice
    const qtyByProduct = new Map<string, number>();
    for (const line of inv.lines) {
      qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) || 0) + line.qty);
    }

    for (const [productId, soldQty] of qtyByProduct.entries()) {
      const product = await ProductModel.findOne({ _id: productId, shopId: tenant.shopId })
        .session(session)
        .exec();
      if (!product) continue;

      const beforeQty = product.stockQty;
      const afterQty = beforeQty + soldQty;
      await ProductModel.updateOne(
        { _id: product._id, shopId: tenant.shopId },
        { $set: { stockQty: afterQty, updatedAt: now } },
        { session }
      ).exec();

      await StockMovementModel.create(
        [
          {
            _id: makeId('sm'),
            shopId: tenant.shopId,
            productId: product._id,
            productNameSnapshot: product.name,
            type: 'void_reversal',
            qtyDelta: soldQty,
            beforeQty,
            afterQty,
            referenceType: 'invoice',
            referenceId: inv.invoiceNo,
            reason: `Void reversal: ${reason.trim()}`,
            actorId: auth.userId,
            actorName: auth.name,
            occurredAt: now,
          },
        ],
        { session }
      );
    }

    if (inv.creditAmount > 0 && inv.customerId) {
      const currentBal = await getCustomerBalanceFromLedger(
        tenant.shopId,
        inv.customerId,
        session
      );
      await CreditLedgerEntryModel.create(
        [
          {
            _id: makeId('cle'),
            shopId: tenant.shopId,
            customerId: inv.customerId,
            invoiceId: inv._id,
            reference: `REV-${inv.invoiceNo}`,
            type: 'reversal',
            amount: -inv.creditAmount,
            resultingBalance: round2(currentBal - inv.creditAmount),
            note: `Void reversal of ${inv.invoiceNo}: ${reason.trim()}`,
            actorId: auth.userId,
            actorName: auth.name,
            occurredAt: now,
          },
        ],
        { session }
      );
    }

    const voided = await InvoiceModel.findOneAndUpdate(
      { _id: inv._id, shopId: tenant.shopId, status: 'completed' },
      {
        $set: {
          status: 'voided',
          voidReason: reason.trim(),
          voidedAt: now,
          voidedBy: auth.name,
        },
      },
      { new: true, session }
    ).exec();

    if (!voided) {
      throw Errors.conflict('Invoice was already voided.');
    }

    await recordAuditEvent(
      {
        shopId: tenant.shopId,
        correlationId,
        actorId: auth.userId,
        actorName: auth.name,
        actorRole: tenant.role,
        action: 'invoice:void',
        entityType: 'Invoice',
        entityRef: inv.invoiceNo,
        summary: `Voided invoice ${inv.invoiceNo} (₹${inv.grandTotal.toFixed(2)}) and reversed stock/credit`,
        beforeValue: 'completed',
        afterValue: 'voided',
        reason: reason.trim(),
        outcome: 'success',
      },
      session
    );

    return voided.toJSON();
  });
}

export async function markWhatsAppShare(
  shopId: string,
  invoiceId: string,
  status: 'share_opened' | 'share_cancelled'
) {
  const updated = await invoiceRepo.updateById(shopId, invoiceId, {
    $set: { whatsappShareStatus: status },
  });
  if (!updated) throw Errors.notFound('Invoice not found.');
  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}
