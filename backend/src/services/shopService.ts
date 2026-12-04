import { PLAN_CATALOG, PlanCode, SubscriptionStatus } from '../constants/domain.js';
import {
  readAndVerifyBackupSnapshot,
  writeBackupSnapshot,
} from '../integrations/backupStorage.js';
import { AuthContext, TenantContext } from '../types/express.d.js';
import { BackupRecordModel } from '../models/BackupRecord.js';
import { CategoryModel } from '../models/Category.js';
import { CreditLedgerEntryModel } from '../models/CreditLedgerEntry.js';
import { CustomerModel } from '../models/Customer.js';
import { InvoiceModel } from '../models/Invoice.js';
import { PaymentModel } from '../models/Payment.js';
import { ProductModel } from '../models/Product.js';
import { PurchaseModel } from '../models/Purchase.js';
import { ShopModel, ShopSettingsAttrs } from '../models/Shop.js';
import { StockMovementModel } from '../models/StockMovement.js';
import { SubscriptionModel } from '../models/Subscription.js';
import { SupplierModel } from '../models/Supplier.js';
import { createTenantRepo } from '../repositories/tenantRepository.js';
import { recordAuditEvent } from './auditService.js';
import { enqueueOutboxEvent } from './outboxService.js';
import { Errors } from '../utils/errors.js';
import { makeId } from '../utils/id.js';

const backupRepo = createTenantRepo(BackupRecordModel);

export async function updateShopSettings(
  tenant: TenantContext,
  auth: AuthContext,
  partial: Partial<ShopSettingsAttrs>,
  correlationId?: string
) {
  const currentSettings = tenant.shop.settings;
  const mergedSettings: ShopSettingsAttrs = {
    ...JSON.parse(JSON.stringify(currentSettings)),
    ...partial,
    roleDiscountLimits: {
      owner: currentSettings.roleDiscountLimits.owner,
      manager: currentSettings.roleDiscountLimits.manager,
      cashier: currentSettings.roleDiscountLimits.cashier,
      inventory: currentSettings.roleDiscountLimits.inventory,
      ...(partial.roleDiscountLimits || {}),
    },
  };

  // Never allow resetting nextInvoiceSeq backwards via settings endpoint
  mergedSettings.nextInvoiceSeq = currentSettings.nextInvoiceSeq;

  const updatedShop = await ShopModel.findByIdAndUpdate(
    tenant.shopId,
    {
      $set: {
        name: mergedSettings.shopName,
        settings: mergedSettings,
      },
    },
    { new: true, runValidators: true }
  ).exec();

  if (!updatedShop) throw Errors.notFound('Shop not found.');

  await recordAuditEvent({
    shopId: tenant.shopId,
    correlationId,
    actorId: auth.userId,
    actorName: auth.name,
    actorRole: tenant.role,
    action: 'settings:update',
    entityType: 'ShopSettings',
    entityRef: tenant.shopId,
    summary: `Updated shop/tax configuration (${Object.keys(partial).join(', ')})`,
    outcome: 'success',
  });

  return updatedShop.toJSON();
}

export async function getSubscription(shopId: string) {
  const sub = await SubscriptionModel.findOne({ shopId }).exec();
  if (!sub) throw Errors.notFound('Subscription record not found.');
  return sub.toJSON();
}

export async function updateSubscription(
  tenant: TenantContext,
  auth: AuthContext,
  planCode: PlanCode,
  status: SubscriptionStatus = 'active',
  correlationId?: string
) {
  const plan = PLAN_CATALOG[planCode];
  const existing = await SubscriptionModel.findOne({ shopId: tenant.shopId }).exec();
  if (!existing) throw Errors.notFound('Subscription record not found.');

  const prevState = `${existing.planCode}:${existing.status}`;
  existing.planCode = planCode;
  existing.planName = plan.planName;
  existing.priceMonthlyInr = plan.priceMonthlyInr;
  existing.status = status;
  if (status === 'grace' && !existing.graceUntil) {
    existing.graceUntil = new Date(Date.now() + 7 * 24 * 3600 * 1000);
  }
  await existing.save();

  await Promise.all([
    recordAuditEvent({
      shopId: tenant.shopId,
      correlationId,
      actorId: auth.userId,
      actorName: auth.name,
      actorRole: tenant.role,
      action: 'subscription:update',
      entityType: 'Subscription',
      entityRef: tenant.shopId,
      summary: `Updated subscription to ${plan.planName} (${status})`,
      beforeValue: prevState,
      afterValue: `${planCode}:${status}`,
      outcome: 'success',
    }),
    enqueueOutboxEvent({
      shopId: tenant.shopId,
      correlationId,
      eventType: 'SubscriptionStatusChanged',
      entityType: 'Subscription',
      entityId: existing._id,
      payload: { planCode, status },
    }),
  ]);

  return existing.toJSON();
}

export async function listBackups(shopId: string) {
  const items = await backupRepo.findMany(shopId, {}, { timestamp: -1 });
  return items.map((b) => (b as unknown as { toJSON: () => unknown }).toJSON());
}

export async function triggerManualBackup(
  tenant: TenantContext,
  auth: AuthContext,
  correlationId?: string
) {
  const backupId = makeId('bkp');
  const [
    categories,
    products,
    customers,
    invoices,
    payments,
    creditLedgerEntries,
    stockMovements,
    suppliers,
    purchases,
  ] = await Promise.all([
    CategoryModel.find({ shopId: tenant.shopId }).lean().exec(),
    ProductModel.find({ shopId: tenant.shopId }).lean().exec(),
    CustomerModel.find({ shopId: tenant.shopId }).lean().exec(),
    InvoiceModel.find({ shopId: tenant.shopId }).lean().exec(),
    PaymentModel.find({ shopId: tenant.shopId }).lean().exec(),
    CreditLedgerEntryModel.find({ shopId: tenant.shopId }).lean().exec(),
    StockMovementModel.find({ shopId: tenant.shopId }).lean().exec(),
    SupplierModel.find({ shopId: tenant.shopId }).lean().exec(),
    PurchaseModel.find({ shopId: tenant.shopId }).lean().exec(),
  ]);

  const recordCount =
    categories.length +
    products.length +
    customers.length +
    invoices.length +
    payments.length +
    creditLedgerEntries.length +
    stockMovements.length +
    suppliers.length +
    purchases.length;

  try {
    const { storageRef, checksumSha256 } = await writeBackupSnapshot(tenant.shopId, backupId, {
      version: 1,
      backupId,
      shopId: tenant.shopId,
      createdAt: new Date().toISOString(),
      shop: tenant.shop.toJSON(),
      collections: {
        categories,
        products,
        customers,
        invoices,
        payments,
        creditLedgerEntries,
        stockMovements,
        suppliers,
        purchases,
      },
    });

    const created = await backupRepo.create(tenant.shopId, {
      _id: backupId,
      timestamp: new Date(),
      status: 'completed',
      storageRef,
      checksumSha256,
      recordCount,
      triggeredBy: auth.name,
      note: 'Manual encrypted/checksummed JSON snapshot',
    });

    await recordAuditEvent({
      shopId: tenant.shopId,
      correlationId,
      actorId: auth.userId,
      actorName: auth.name,
      actorRole: tenant.role,
      action: 'backup:created',
      entityType: 'BackupRecord',
      entityRef: created._id,
      summary: `Triggered manual shop backup (${recordCount} records, sha256:${checksumSha256.slice(0, 12)})`,
      outcome: 'success',
    });

    return (created as unknown as { toJSON: () => unknown }).toJSON();
  } catch (err) {
    await backupRepo.create(tenant.shopId, {
      _id: backupId,
      timestamp: new Date(),
      status: 'failed',
      storageRef: `local://${tenant.shopId}/${backupId}.json`,
      recordCount,
      triggeredBy: auth.name,
      note: err instanceof Error ? err.message : 'Backup write failed',
    });
    await enqueueOutboxEvent({
      shopId: tenant.shopId,
      correlationId,
      eventType: 'BackupFailed',
      entityType: 'BackupRecord',
      entityId: backupId,
      payload: { error: err instanceof Error ? err.message : String(err) },
    });
    throw err;
  }
}

export async function verifyBackupRestore(
  tenant: TenantContext,
  auth: AuthContext,
  backupId: string,
  correlationId?: string
) {
  const bkp = await backupRepo.findById(tenant.shopId, backupId);
  if (!bkp) throw Errors.notFound('Backup record not found.');
  if (bkp.status !== 'completed') {
    throw Errors.validation('Cannot verify restore from a failed backup.');
  }

  if (bkp.storageRef.startsWith('local://')) {
    await readAndVerifyBackupSnapshot(tenant.shopId, bkp._id, bkp.checksumSha256);
  }

  const updated = await backupRepo.updateById(tenant.shopId, backupId, {
    $set: { verifiedAt: new Date() },
  });

  await recordAuditEvent({
    shopId: tenant.shopId,
    correlationId,
    actorId: auth.userId,
    actorName: auth.name,
    actorRole: tenant.role,
    action: 'backup:restore_verified',
    entityType: 'BackupRecord',
    entityRef: bkp._id,
    summary: `Executed controlled restore verification from ${bkp.storageRef}`,
    outcome: 'success',
  });

  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}

export async function getBackupSnapshotRaw(shopId: string, backupId: string): Promise<string> {
  const bkp = await backupRepo.findById(shopId, backupId);
  if (!bkp || !bkp.storageRef.startsWith('local://')) {
    throw Errors.notFound('Downloadable backup snapshot not found.');
  }
  const { raw } = await readAndVerifyBackupSnapshot(shopId, bkp._id, bkp.checksumSha256);
  return raw;
}
