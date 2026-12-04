import { ClientSession } from 'mongoose';
import { withTransaction } from '../config/database.js';
import { CreditLedgerEntryModel } from '../models/CreditLedgerEntry.js';
import { CustomerAttrs, CustomerModel } from '../models/Customer.js';
import { InvoiceModel } from '../models/Invoice.js';
import { PaymentModel } from '../models/Payment.js';
import { createTenantRepo } from '../repositories/tenantRepository.js';
import { AuthContext, TenantContext } from '../types/express.d.js';
import { Errors } from '../utils/errors.js';
import { makeId } from '../utils/id.js';
import { round2 } from '../utils/math.js';
import { recordAuditEvent } from './auditService.js';

const customerRepo = createTenantRepo(CustomerModel);
const ledgerRepo = createTenantRepo(CreditLedgerEntryModel);
const invoiceRepo = createTenantRepo(InvoiceModel);

function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, '');
}

export async function getCustomerBalanceFromLedger(
  shopId: string,
  customerId: string,
  session?: ClientSession
): Promise<number> {
  const agg = await CreditLedgerEntryModel.aggregate([
    { $match: { shopId, customerId } },
    { $group: { _id: '$customerId', total: { $sum: '$amount' } } },
  ])
    .session(session || null)
    .exec();

  if (agg.length === 0) return 0;
  return round2(Number(agg[0].total) || 0);
}

export async function listCustomers(
  shopId: string,
  query: { q?: string; active?: 'true' | 'false' | 'all' }
) {
  const filter: Record<string, unknown> = {};
  if (query.active === 'true') filter.active = true;
  if (query.active === 'false') filter.active = false;
  if (query.q && query.q.trim()) {
    const rx = new RegExp(query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { phone: rx }];
  }

  const [customers, balances] = await Promise.all([
    customerRepo.findMany(shopId, filter, { createdAt: -1 }),
    CreditLedgerEntryModel.aggregate([
      { $match: { shopId } },
      { $group: { _id: '$customerId', balance: { $sum: '$amount' } } },
    ]).exec(),
  ]);

  const balMap = new Map<string, number>(
    balances.map((b: { _id: string; balance: number }) => [b._id, round2(b.balance)])
  );

  return customers.map((c) => {
    const json = (c as unknown as { toJSON: () => Record<string, unknown> }).toJSON();
    return {
      ...json,
      balance: balMap.get(c._id) ?? 0,
    };
  });
}

export async function createCustomer(
  tenant: TenantContext,
  payload: Omit<CustomerAttrs, '_id' | 'shopId' | 'createdAt'>
) {
  const cleanPhone = normalizePhone(payload.phone);
  if (cleanPhone.length < 10) {
    throw Errors.validation('Valid 10-digit mobile number is required.');
  }

  if (tenant.shop.settings.duplicatePhonePolicy === 'block') {
    const dup = await customerRepo.findOne(tenant.shopId, { phone: cleanPhone });
    if (dup) {
      throw Errors.conflict(`A customer with mobile ${cleanPhone} (${dup.name}) already exists.`);
    }
  }

  const created = await customerRepo.create(tenant.shopId, {
    _id: makeId('cust'),
    name: payload.name.trim(),
    phone: cleanPhone,
    address: payload.address?.trim(),
    notes: payload.notes?.trim(),
    creditLimit: payload.creditLimit ?? 5000,
    active: payload.active ?? true,
    createdAt: new Date(),
  });

  return {
    ...(created as unknown as { toJSON: () => Record<string, unknown> }).toJSON(),
    balance: 0,
  };
}

export async function updateCustomer(
  tenant: TenantContext,
  customerId: string,
  payload: Partial<Omit<CustomerAttrs, '_id' | 'shopId' | 'createdAt'>>
) {
  const existing = await customerRepo.findById(tenant.shopId, customerId);
  if (!existing) throw Errors.notFound('Customer not found.');

  const updates: Record<string, unknown> = {};
  if (payload.name !== undefined) updates.name = payload.name.trim();
  if (payload.address !== undefined) updates.address = payload.address.trim();
  if (payload.notes !== undefined) updates.notes = payload.notes.trim();
  if (payload.creditLimit !== undefined) updates.creditLimit = payload.creditLimit;
  if (payload.active !== undefined) updates.active = payload.active;

  if (payload.phone !== undefined) {
    const cleanPhone = normalizePhone(payload.phone);
    if (cleanPhone.length < 10) {
      throw Errors.validation('Valid 10-digit mobile number is required.');
    }
    if (tenant.shop.settings.duplicatePhonePolicy === 'block') {
      const dup = await customerRepo.findOne(tenant.shopId, {
        phone: cleanPhone,
        _id: { $ne: customerId },
      });
      if (dup) {
        throw Errors.conflict(`A customer with mobile ${cleanPhone} (${dup.name}) already exists.`);
      }
    }
    updates.phone = cleanPhone;
  }

  const updated = await customerRepo.updateById(tenant.shopId, customerId, { $set: updates });
  const balance = await getCustomerBalanceFromLedger(tenant.shopId, customerId);
  return {
    ...(updated as unknown as { toJSON: () => Record<string, unknown> }).toJSON(),
    balance,
  };
}

export async function toggleCustomerActive(
  tenant: TenantContext,
  auth: AuthContext,
  customerId: string,
  correlationId?: string
) {
  const existing = await customerRepo.findById(tenant.shopId, customerId);
  if (!existing) throw Errors.notFound('Customer not found.');

  const nextActive = !existing.active;
  const updated = await customerRepo.updateById(tenant.shopId, customerId, {
    $set: { active: nextActive },
  });

  await recordAuditEvent({
    shopId: tenant.shopId,
    correlationId,
    actorId: auth.userId,
    actorName: auth.name,
    actorRole: tenant.role,
    action: nextActive ? 'customer:reactivate' : 'customer:deactivate',
    entityType: 'Customer',
    entityRef: existing.name,
    summary: `${nextActive ? 'Reactivated' : 'Deactivated'} customer ${existing.name} (ledger history preserved)`,
    outcome: 'success',
  });

  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}

export async function getCustomerLedger(shopId: string, customerId: string) {
  const customer = await customerRepo.findById(shopId, customerId);
  if (!customer) throw Errors.notFound('Customer not found.');

  const [balance, entries, invoices] = await Promise.all([
    getCustomerBalanceFromLedger(shopId, customerId),
    ledgerRepo.findMany(shopId, { customerId }, { occurredAt: -1 }),
    invoiceRepo.findMany(shopId, { customerId }, { createdAt: -1 }),
  ]);

  return {
    customer: (customer as unknown as { toJSON: () => unknown }).toJSON(),
    balance,
    entries: entries.map((e) => (e as unknown as { toJSON: () => unknown }).toJSON()),
    invoices: invoices.map((i) => (i as unknown as { toJSON: () => unknown }).toJSON()),
  };
}

export async function recordRepayment(
  tenant: TenantContext,
  auth: AuthContext,
  customerId: string,
  payload: { amount: number; method: 'cash' | 'upi' | 'card'; note?: string },
  correlationId?: string
) {
  return withTransaction(async (session) => {
    const customer = await CustomerModel.findOne({ _id: customerId, shopId: tenant.shopId })
      .session(session)
      .exec();
    if (!customer) throw Errors.notFound('Customer not found.');

    const amount = round2(payload.amount);
    if (amount <= 0) {
      throw Errors.validation('Repayment amount must be positive.');
    }

    const currentBal = await getCustomerBalanceFromLedger(tenant.shopId, customer._id, session);
    if (amount > currentBal && !tenant.shop.settings.allowAdvanceCredit) {
      throw Errors.validation(
        `Repayment of ₹${amount.toFixed(2)} exceeds outstanding balance (₹${currentBal.toFixed(2)}). Advance credit is disabled in shop settings.`
      );
    }

    const now = new Date();
    const ref = `REP-${Date.now().toString().slice(-4)}`;
    const paymentId = makeId('pay');

    const [payment] = await PaymentModel.create(
      [
        {
          _id: paymentId,
          shopId: tenant.shopId,
          customerId: customer._id,
          method: payload.method,
          amount,
          kind: 'credit_repayment',
          reference: ref,
          occurredAt: now,
          actorId: auth.userId,
          actorName: auth.name,
        },
      ],
      { session }
    );

    const resultingBalance = round2(currentBal - amount);
    const [entry] = await CreditLedgerEntryModel.create(
      [
        {
          _id: makeId('cle'),
          shopId: tenant.shopId,
          customerId: customer._id,
          paymentId,
          reference: ref,
          type: 'repayment',
          amount: -amount,
          resultingBalance,
          paymentMethod: payload.method,
          note: payload.note?.trim() || `${payload.method.toUpperCase()} repayment`,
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
        action: 'credit:repayment',
        entityType: 'Customer',
        entityRef: customer.name,
        summary: `Recorded ₹${amount.toFixed(2)} ${payload.method.toUpperCase()} repayment (${ref})`,
        beforeValue: `₹${currentBal.toFixed(2)}`,
        afterValue: `₹${resultingBalance.toFixed(2)}`,
        reason: payload.note?.trim() || 'Customer udhaar repayment',
        outcome: 'success',
      },
      session
    );

    return {
      payment: payment.toJSON(),
      entry: entry.toJSON(),
      customer: customer.toJSON(),
      balance: resultingBalance,
    };
  });
}
