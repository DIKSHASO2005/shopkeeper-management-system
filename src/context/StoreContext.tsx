import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { SEED_STATE, TenantDatabaseState } from '../data/seedData';
import {
  AuditEvent,
  BackupRecord,
  Category,
  CreditLedgerEntry,
  Customer,
  Invoice,
  Membership,
  Payment,
  PaymentMethod,
  Permission,
  Product,
  Purchase,
  PurchaseLine,
  Role,
  Shop,
  ShopSettings,
  StaffInvitation,
  StockMovement,
  SubscriptionRecord,
  Supplier,
  User,
} from '../types/domain';
import { computeBillTotals, round2 } from '../utils/format';
import { hasPermission } from '../utils/rbac';

const STORAGE_KEY = 'sms_tenant_db_v1';
const SESSION_KEY = 'sms_active_session_v1';

export interface AuthSession {
  userId: string;
  shopId: string;
  expiresAt: number;
  locked: boolean;
}

export interface ActionResult<T = unknown> {
  ok: boolean;
  error?: string;
  code?: 'DENIED' | 'VALIDATION' | 'CONFLICT' | 'NOT_FOUND' | 'NETWORK_TIMEOUT' | 'SESSION_EXPIRED';
  data?: T;
}

export interface BillSubmitInput {
  idempotencyKey: string;
  items: { productId: string; qty: number }[];
  discountPercent: number;
  paymentMethod: PaymentMethod;
  cashOrDigitalPaidAmount: number;
  customerId?: string;
  simulateNetworkTimeout?: boolean;
}

interface StoreContextValue {
  session: AuthSession | null;
  activeUser: User | null;
  activeMembership: Membership | null;
  activeShop: Shop | null;
  activeSubscription: SubscriptionRecord | null;

  // Tenant-scoped collections (strictly filtered by resolved shopId)
  categories: Category[];
  products: Product[];
  customers: Customer[];
  invoices: Invoice[];
  payments: Payment[];
  creditLedgerEntries: CreditLedgerEntry[];
  stockMovements: StockMovement[];
  suppliers: Supplier[];
  purchases: Purchase[];
  staffMembers: { user: User; membership: Membership }[];
  invitations: StaffInvitation[];
  auditEvents: AuditEvent[];
  backups: BackupRecord[];

  // Helpers
  can: (perm: Permission) => boolean;
  getCustomerBalance: (customerId: string) => number;
  getCustomerLedger: (customerId: string) => CreditLedgerEntry[];

  // Auth & Session
  signIn: (emailOrPhone: string, password: string) => ActionResult<AuthSession>;
  quickSignInByRole: (role: Role) => ActionResult<AuthSession>;
  signOut: () => void;
  lockSession: () => void;
  unlockSession: (password: string) => ActionResult;
  simulateSessionExpiry: () => void;

  // Billing & Invoices
  commitBill: (input: BillSubmitInput) => ActionResult<Invoice>;
  lookupInvoiceByIdempotencyKey: (key: string) => Invoice | undefined;
  markWhatsAppShare: (invoiceId: string, status: 'share_opened' | 'share_cancelled') => void;
  voidInvoice: (invoiceId: string, reason: string) => ActionResult<Invoice>;

  // Products & Categories
  saveProduct: (payload: Omit<Product, 'id' | 'shopId' | 'updatedAt'> & { id?: string }) => ActionResult<Product>;
  toggleProductActive: (productId: string) => ActionResult<Product>;
  saveCategory: (name: string, description?: string, id?: string) => ActionResult<Category>;

  // Customers & Udhaar
  saveCustomer: (payload: Omit<Customer, 'id' | 'shopId' | 'createdAt'> & { id?: string }) => ActionResult<Customer>;
  toggleCustomerActive: (customerId: string) => ActionResult<Customer>;
  recordRepayment: (payload: {
    customerId: string;
    amount: number;
    method: 'cash' | 'upi' | 'card';
    note?: string;
  }) => ActionResult<{ payment: Payment; entry: CreditLedgerEntry; customer: Customer }>;

  // Inventory
  adjustStock: (payload: { productId: string; newQty: number; reason: string }) => ActionResult<Product>;

  // Suppliers & Purchases
  saveSupplier: (payload: Omit<Supplier, 'id' | 'shopId'> & { id?: string }) => ActionResult<Supplier>;
  toggleSupplierActive: (supplierId: string) => ActionResult<Supplier>;
  createPurchase: (payload: {
    supplierId: string;
    lines: { productId: string; orderedQty: number; unitCost: number }[];
    notes?: string;
  }) => ActionResult<Purchase>;
  receivePurchase: (purchaseId: string, receivedLines: { productId: string; receivedQty: number }[]) => ActionResult<Purchase>;
  cancelPurchase: (purchaseId: string) => ActionResult<Purchase>;

  // Staff & Roles
  inviteStaff: (payload: { name: string; email: string; phone: string; role: Role }) => ActionResult<StaffInvitation>;
  acceptInvitationDemo: (invitationId: string) => ActionResult;
  updateStaffRole: (membershipId: string, newRole: Role) => ActionResult;
  toggleStaffStatus: (membershipId: string) => ActionResult;

  // Settings, Subscription & Backup
  updateShopSettings: (partial: Partial<ShopSettings>) => ActionResult;
  updateSubscriptionPlan: (planCode: 'starter' | 'growth' | 'pro', status?: 'active' | 'grace' | 'suspended') => ActionResult;
  triggerBackup: () => ActionResult<BackupRecord>;
  restoreFromBackup: (backupId: string) => ActionResult;
  testCrossTenantAccess: (foreignRecordId: string) => ActionResult;
  resetDemoDatabase: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeCorrelationId(): string {
  return `corr_${Math.random().toString(36).slice(2, 10)}`;
}

function loadInitialDb(): TenantDatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as TenantDatabaseState;
    }
  } catch {
    // ignore corrupted localStorage
  }
  return SEED_STATE;
}

function loadInitialSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed.userId && parsed.shopId) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<TenantDatabaseState>(loadInitialDb);
  const [session, setSession] = useState<AuthSession | null>(loadInitialSession);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore quota errors
    }
  }, [db]);

  useEffect(() => {
    try {
      if (session) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }, [session]);

  const activeUser = useMemo(() => {
    if (!session) return null;
    return db.users.find((u) => u.id === session.userId && u.status === 'active') || null;
  }, [db.users, session]);

  const activeMembership = useMemo(() => {
    if (!session || !activeUser) return null;
    return (
      db.memberships.find(
        (m) => m.userId === activeUser.id && m.shopId === session.shopId && m.status === 'active'
      ) || null
    );
  }, [db.memberships, session, activeUser]);

  const activeShop = useMemo(() => {
    if (!activeMembership) return null;
    return db.shops.find((s) => s.id === activeMembership.shopId) || null;
  }, [db.shops, activeMembership]);

  const activeSubscription = useMemo(() => {
    if (!activeShop) return null;
    return db.subscriptions.find((s) => s.shopId === activeShop.id) || null;
  }, [db.subscriptions, activeShop]);

  const resolvedShopId = activeShop?.id || '';

  // Strict tenant-scoped views
  const categories = useMemo(
    () => db.categories.filter((c) => c.shopId === resolvedShopId),
    [db.categories, resolvedShopId]
  );
  const products = useMemo(
    () => db.products.filter((p) => p.shopId === resolvedShopId),
    [db.products, resolvedShopId]
  );
  const customers = useMemo(
    () => db.customers.filter((c) => c.shopId === resolvedShopId),
    [db.customers, resolvedShopId]
  );
  const invoices = useMemo(
    () =>
      db.invoices
        .filter((i) => i.shopId === resolvedShopId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.invoices, resolvedShopId]
  );
  const payments = useMemo(
    () =>
      db.payments
        .filter((p) => p.shopId === resolvedShopId)
        .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()),
    [db.payments, resolvedShopId]
  );
  const creditLedgerEntries = useMemo(
    () =>
      db.creditLedgerEntries
        .filter((e) => e.shopId === resolvedShopId)
        .sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()),
    [db.creditLedgerEntries, resolvedShopId]
  );
  const stockMovements = useMemo(
    () =>
      db.stockMovements
        .filter((m) => m.shopId === resolvedShopId)
        .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()),
    [db.stockMovements, resolvedShopId]
  );
  const suppliers = useMemo(
    () => db.suppliers.filter((s) => s.shopId === resolvedShopId),
    [db.suppliers, resolvedShopId]
  );
  const purchases = useMemo(
    () =>
      db.purchases
        .filter((p) => p.shopId === resolvedShopId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.purchases, resolvedShopId]
  );
  const staffMembers = useMemo(() => {
    return db.memberships
      .filter((m) => m.shopId === resolvedShopId)
      .map((membership) => {
        const user = db.users.find((u) => u.id === membership.userId);
        return user ? { user, membership } : null;
      })
      .filter((x): x is { user: User; membership: Membership } => x !== null);
  }, [db.memberships, db.users, resolvedShopId]);

  const invitations = useMemo(
    () => db.invitations.filter((i) => i.shopId === resolvedShopId),
    [db.invitations, resolvedShopId]
  );
  const auditEvents = useMemo(
    () =>
      db.auditEvents
        .filter((a) => a.shopId === resolvedShopId)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    [db.auditEvents, resolvedShopId]
  );
  const backups = useMemo(
    () =>
      db.backups
        .filter((b) => b.shopId === resolvedShopId)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    [db.backups, resolvedShopId]
  );

  const can = (perm: Permission) => {
    if (!activeMembership || session?.locked) return false;
    if (session && Date.now() > session.expiresAt) return false;
    return hasPermission(activeMembership.role, perm);
  };

  const appendAudit = (
    draft: TenantDatabaseState,
    event: Omit<AuditEvent, 'id' | 'shopId' | 'correlationId' | 'actorId' | 'actorName' | 'actorRole' | 'timestamp'>
  ) => {
    if (!activeUser || !activeMembership || !resolvedShopId) return;
    draft.auditEvents.unshift({
      id: makeId('aud'),
      shopId: resolvedShopId,
      correlationId: makeCorrelationId(),
      actorId: activeUser.id,
      actorName: activeUser.name,
      actorRole: activeMembership.role,
      timestamp: new Date().toISOString(),
      ...event,
    });
  };

  const verifySessionAndPerm = (perm: Permission): ActionResult => {
    if (!session || !activeUser || !activeMembership || !activeShop) {
      return { ok: false, code: 'SESSION_EXPIRED', error: 'Authentication required. Please sign in.' };
    }
    if (session.locked || Date.now() > session.expiresAt) {
      return {
        ok: false,
        code: 'SESSION_EXPIRED',
        error: 'Your session has expired or is locked. Please re-authenticate to continue.',
      };
    }
    if (!hasPermission(activeMembership.role, perm)) {
      setDb((prev) => {
        const next = { ...prev, auditEvents: [...prev.auditEvents] };
        appendAudit(next, {
          action: `denied:${perm}`,
          entityType: 'Authorization',
          entityRef: perm,
          summary: `${activeUser.name} (${activeMembership.role}) attempted restricted action ${perm}`,
          outcome: 'denied',
        });
        return next;
      });
      return {
        ok: false,
        code: 'DENIED',
        error: `Access denied: your role (${activeMembership.role}) does not have permission for this action.`,
      };
    }
    return { ok: true };
  };

  const getCustomerBalance = (customerId: string): number => {
    const entries = creditLedgerEntries.filter((e) => e.customerId === customerId);
    if (entries.length === 0) return 0;
    return round2(entries.reduce((sum, e) => sum + e.amount, 0));
  };

  const getCustomerLedger = (customerId: string): CreditLedgerEntry[] => {
    return creditLedgerEntries
      .filter((e) => e.customerId === customerId)
      .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());
  };

  // Auth
  const signIn = (emailOrPhone: string, password: string): ActionResult<AuthSession> => {
    const q = emailOrPhone.trim().toLowerCase();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === q || u.phone === emailOrPhone.trim()
    );
    // FR-AUTH-01: generic error, do not expose whether account exists
    if (!user || user.passwordHashLabel !== password) {
      return { ok: false, code: 'VALIDATION', error: 'Invalid credentials. Please check your login details.' };
    }
    if (user.status !== 'active') {
      return { ok: false, code: 'DENIED', error: 'Invalid credentials or inactive account.' };
    }
    const membership = db.memberships.find((m) => m.userId === user.id && m.status === 'active');
    if (!membership) {
      return { ok: false, code: 'DENIED', error: 'No active shop membership found for this account.' };
    }
    const newSession: AuthSession = {
      userId: user.id,
      shopId: membership.shopId,
      expiresAt: Date.now() + 8 * 3600 * 1000,
      locked: false,
    };
    setSession(newSession);
    setDb((prev) => ({
      ...prev,
      auditEvents: [
        {
          id: makeId('aud'),
          shopId: membership.shopId,
          correlationId: makeCorrelationId(),
          actorId: user.id,
          actorName: user.name,
          actorRole: membership.role,
          action: 'auth:login_success',
          entityType: 'Session',
          entityRef: user.id,
          summary: `${user.name} signed in as ${membership.role}`,
          outcome: 'success',
          timestamp: new Date().toISOString(),
        },
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, data: newSession };
  };

  const quickSignInByRole = (role: Role): ActionResult<AuthSession> => {
    const membership = db.memberships.find(
      (m) => m.shopId === 'shop_annapurna' && m.role === role && m.status === 'active'
    );
    if (!membership) {
      return { ok: false, error: 'No active user found for this role.' };
    }
    const user = db.users.find((u) => u.id === membership.userId && u.status === 'active');
    if (!user) {
      return { ok: false, error: 'The demo user for this role is deactivated.' };
    }
    const newSession: AuthSession = {
      userId: user.id,
      shopId: membership.shopId,
      expiresAt: Date.now() + 8 * 3600 * 1000,
      locked: false,
    };
    setSession(newSession);
    setDb((prev) => ({
      ...prev,
      auditEvents: [
        {
          id: makeId('aud'),
          shopId: membership.shopId,
          correlationId: makeCorrelationId(),
          actorId: user.id,
          actorName: user.name,
          actorRole: membership.role,
          action: 'auth:login_success',
          entityType: 'Session',
          entityRef: user.id,
          summary: `${user.name} signed in as ${membership.role}`,
          outcome: 'success',
          timestamp: new Date().toISOString(),
        },
        ...prev.auditEvents,
      ],
    }));
    return { ok: true, data: newSession };
  };

  const signOut = () => {
    setSession(null);
  };

  const lockSession = () => {
    setSession((prev) => (prev ? { ...prev, locked: true } : null));
  };

  const simulateSessionExpiry = () => {
    setSession((prev) => (prev ? { ...prev, expiresAt: Date.now() - 1000 } : null));
  };

  const unlockSession = (password: string): ActionResult => {
    if (!activeUser) return { ok: false, error: 'No active user.' };
    if (activeUser.passwordHashLabel !== password) {
      return { ok: false, code: 'VALIDATION', error: 'Invalid credentials. Please try again.' };
    }
    setSession((prev) =>
      prev ? { ...prev, locked: false, expiresAt: Date.now() + 8 * 3600 * 1000 } : null
    );
    return { ok: true };
  };

  const lookupInvoiceByIdempotencyKey = (key: string) => {
    return invoices.find((i) => i.idempotencyKey === key);
  };

  // Atomic checkout
  const commitBill = (input: BillSubmitInput): ActionResult<Invoice> => {
    const authCheck = verifySessionAndPerm('invoice:create');
    if (!authCheck.ok) return authCheck as ActionResult<Invoice>;
    if (!activeShop || !activeUser || !activeMembership) {
      return { ok: false, error: 'Shop context unavailable.' };
    }

    // 1. Idempotency check (FR-BILL-10)
    const existing = db.invoices.find(
      (i) => i.shopId === activeShop.id && i.idempotencyKey === input.idempotencyKey
    );
    if (existing) {
      return { ok: true, data: existing };
    }

    // 2. Tax configuration check (PRD §10)
    if (!activeShop.settings.taxConfigured) {
      return {
        ok: false,
        code: 'VALIDATION',
        error: 'Tax configuration is incomplete. Please configure GST settings in Shop Settings before billing.',
      };
    }

    // 3. Cart validation (FR-BILL-02)
    if (!input.items || input.items.length === 0) {
      return { ok: false, code: 'VALIDATION', error: 'Cart is empty. Add at least one product before completing the bill.' };
    }

    // 4. Discount boundary check (FR-BILL-05)
    const maxDiscount = activeShop.settings.roleDiscountLimits[activeMembership.role] ?? 0;
    if (input.discountPercent < 0 || input.discountPercent > maxDiscount) {
      return {
        ok: false,
        code: 'DENIED',
        error: `Discount of ${input.discountPercent}% exceeds your role limit (${maxDiscount}%).`,
      };
    }

    // 5. Revalidate products & stock atomically (FR-BILL-03, FR-PROD-03)
    const resolvedLines: { product: Product; qty: number }[] = [];
    for (const item of input.items) {
      if (!Number.isInteger(item.qty) || item.qty <= 0) {
        return { ok: false, code: 'VALIDATION', error: 'Quantities must be positive whole numbers.' };
      }
      const product = db.products.find((p) => p.id === item.productId && p.shopId === activeShop.id);
      if (!product) {
        return { ok: false, code: 'NOT_FOUND', error: 'One or more products were not found in this shop.' };
      }
      if (!product.active) {
        return { ok: false, code: 'VALIDATION', error: `"${product.name}" is inactive and cannot be billed.` };
      }
      if (product.stockQty < item.qty) {
        return {
          ok: false,
          code: 'CONFLICT',
          error: `Insufficient stock for "${product.name}". Available: ${product.stockQty} ${product.unit}.`,
        };
      }
      resolvedLines.push({ product, qty: item.qty });
    }

    // 6. Authoritative server-side total recalculation (Arch §2)
    const totals = computeBillTotals(resolvedLines, input.discountPercent, activeShop.settings.taxMode);

    let paidAmount = totals.grandTotal;
    let creditAmount = 0;

    if (input.paymentMethod === 'credit') {
      paidAmount = 0;
      creditAmount = totals.grandTotal;
    } else if (input.paymentMethod === 'partial') {
      const paid = round2(input.cashOrDigitalPaidAmount);
      if (paid <= 0 || paid >= totals.grandTotal) {
        return {
          ok: false,
          code: 'VALIDATION',
          error: 'For partial payment, paid amount must be greater than ₹0 and less than the grand total.',
        };
      }
      paidAmount = paid;
      creditAmount = round2(totals.grandTotal - paid);
    }

    // 7. Customer validation for credit or guest policy (FR-CUST-02, FR-CREDIT-05)
    let selectedCustomer: Customer | undefined;
    if (input.customerId) {
      selectedCustomer = db.customers.find(
        (c) => c.id === input.customerId && c.shopId === activeShop.id
      );
      if (!selectedCustomer) {
        return { ok: false, code: 'NOT_FOUND', error: 'Selected customer account not found.' };
      }
      if (creditAmount > 0 && !selectedCustomer.active) {
        return {
          ok: false,
          code: 'VALIDATION',
          error: `Customer "${selectedCustomer.name}" is deactivated and cannot be selected for new credit sales.`,
        };
      }
    }

    if (creditAmount > 0 && !selectedCustomer) {
      return {
        ok: false,
        code: 'VALIDATION',
        error: 'A credit or partial-udhaar bill cannot be completed without selecting an active customer account.',
      };
    }

    if (creditAmount === 0 && !selectedCustomer && !activeShop.settings.allowGuestCashSales) {
      return {
        ok: false,
        code: 'VALIDATION',
        error: 'Guest cash sales are disabled in shop policy. Please select or create a customer.',
      };
    }

    // Simulated network timeout for testing PRD §11.7 failure recovery
    if (input.simulateNetworkTimeout) {
      return {
        ok: false,
        code: 'NETWORK_TIMEOUT',
        error: 'Network timeout while confirming bill. Check transaction status or retry safely with the same submission reference.',
      };
    }

    // 8. Atomic DB transaction: Invoice + InvoiceLines + Payment + StockMovements + CreditLedger + Outbox/Audit
    const nowIso = new Date().toISOString();
    const seq = activeShop.settings.nextInvoiceSeq;
    const invoiceNo = `${activeShop.settings.invoicePrefix}-${seq}`;
    const invoiceId = makeId('inv');

    const invoice: Invoice = {
      id: invoiceId,
      shopId: activeShop.id,
      invoiceNo,
      idempotencyKey: input.idempotencyKey,
      customerId: selectedCustomer?.id,
      customerNameSnapshot: selectedCustomer ? selectedCustomer.name : 'Walk-in Customer',
      customerPhoneSnapshot: selectedCustomer?.phone,
      lines: totals.lines.map((l, idx) => ({
        ...l,
        id: `${invoiceId}_line_${idx + 1}`,
        shopId: activeShop.id,
        invoiceId,
      })),
      subtotal: totals.subtotal,
      discountPercent: input.discountPercent,
      discountAmount: totals.discountAmount,
      discountActorName: input.discountPercent > 0 ? activeUser.name : undefined,
      cgstAmount: totals.cgstAmount,
      sgstAmount: totals.sgstAmount,
      taxTotal: totals.taxTotal,
      taxModeSnapshot: activeShop.settings.taxMode,
      grandTotal: totals.grandTotal,
      paidAmount,
      creditAmount,
      paymentMethod: input.paymentMethod,
      status: 'completed',
      cashierId: activeUser.id,
      cashierName: activeUser.name,
      createdAt: nowIso,
      whatsappShareStatus: 'not_shared',
    };

    const newStockMovements: StockMovement[] = [];
    const updatedProducts = db.products.map((p) => {
      if (p.shopId !== activeShop.id) return p;
      const soldLine = resolvedLines.find((rl) => rl.product.id === p.id);
      if (!soldLine) return p;
      const afterQty = p.stockQty - soldLine.qty;
      newStockMovements.push({
        id: makeId('sm'),
        shopId: activeShop.id,
        productId: p.id,
        productNameSnapshot: p.name,
        type: 'sale',
        qtyDelta: -soldLine.qty,
        beforeQty: p.stockQty,
        afterQty,
        referenceType: 'invoice',
        referenceId: invoiceNo,
        actorId: activeUser.id,
        actorName: activeUser.name,
        occurredAt: nowIso,
      });
      return { ...p, stockQty: afterQty, updatedAt: nowIso };
    });

    const newPayments: Payment[] = [];
    if (paidAmount > 0) {
      const method: 'cash' | 'upi' | 'card' =
        input.paymentMethod === 'upi' || input.paymentMethod === 'card'
          ? input.paymentMethod
          : 'cash';
      newPayments.push({
        id: makeId('pay'),
        shopId: activeShop.id,
        invoiceId,
        customerId: selectedCustomer?.id,
        method,
        amount: paidAmount,
        kind: 'sale_payment',
        reference: `PAY-${seq}`,
        occurredAt: nowIso,
        actorId: activeUser.id,
        actorName: activeUser.name,
      });
    }

    const newLedgerEntries: CreditLedgerEntry[] = [];
    if (creditAmount > 0 && selectedCustomer) {
      const currentBal = getCustomerBalance(selectedCustomer.id);
      const resultingBalance = round2(currentBal + creditAmount);
      newLedgerEntries.push({
        id: makeId('cle'),
        shopId: activeShop.id,
        customerId: selectedCustomer.id,
        invoiceId,
        reference: invoiceNo,
        type: 'credit_charge',
        amount: creditAmount,
        resultingBalance,
        note: `Credit portion from invoice ${invoiceNo}`,
        actorId: activeUser.id,
        actorName: activeUser.name,
        occurredAt: nowIso,
      });
    }

    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        shops: prev.shops.map((s) =>
          s.id === activeShop.id
            ? { ...s, settings: { ...s.settings, nextInvoiceSeq: s.settings.nextInvoiceSeq + 1 } }
            : s
        ),
        products: updatedProducts,
        invoices: [invoice, ...prev.invoices],
        payments: [...newPayments, ...prev.payments],
        stockMovements: [...newStockMovements, ...prev.stockMovements],
        creditLedgerEntries: [...prev.creditLedgerEntries, ...newLedgerEntries],
        auditEvents: [...prev.auditEvents],
      };
      if (input.discountPercent > 0) {
        appendAudit(next, {
          action: 'billing:discount_applied',
          entityType: 'Invoice',
          entityRef: invoiceNo,
          summary: `Applied ${input.discountPercent}% discount (₹${totals.discountAmount.toFixed(2)}) on ${invoiceNo}`,
          outcome: 'success',
        });
      }
      return next;
    });

    return { ok: true, data: invoice };
  };

  const markWhatsAppShare = (invoiceId: string, status: 'share_opened' | 'share_cancelled') => {
    setDb((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.id === invoiceId && inv.shopId === resolvedShopId
          ? { ...inv, whatsappShareStatus: status }
          : inv
      ),
    }));
  };

  const voidInvoice = (invoiceId: string, reason: string): ActionResult<Invoice> => {
    const authCheck = verifySessionAndPerm('invoice:void');
    if (!authCheck.ok) return authCheck as ActionResult<Invoice>;
    if (!reason.trim()) {
      return { ok: false, code: 'VALIDATION', error: 'A reversal reason is required to void an invoice.' };
    }

    const inv = db.invoices.find((i) => i.id === invoiceId && i.shopId === resolvedShopId);
    if (!inv) return { ok: false, code: 'NOT_FOUND', error: 'Invoice not found.' };
    if (inv.status === 'voided') return { ok: false, code: 'CONFLICT', error: 'Invoice is already voided.' };

    const nowIso = new Date().toISOString();
    const reversingMovements: StockMovement[] = [];

    const updatedProducts = db.products.map((p) => {
      if (p.shopId !== resolvedShopId) return p;
      const soldQty = inv.lines
        .filter((l) => l.productId === p.id)
        .reduce((acc, l) => acc + l.qty, 0);
      if (soldQty === 0) return p;
      const afterQty = p.stockQty + soldQty;
      reversingMovements.push({
        id: makeId('sm'),
        shopId: resolvedShopId,
        productId: p.id,
        productNameSnapshot: p.name,
        type: 'void_reversal',
        qtyDelta: soldQty,
        beforeQty: p.stockQty,
        afterQty,
        referenceType: 'invoice',
        referenceId: inv.invoiceNo,
        reason: `Void reversal: ${reason}`,
        actorId: activeUser!.id,
        actorName: activeUser!.name,
        occurredAt: nowIso,
      });
      return { ...p, stockQty: afterQty, updatedAt: nowIso };
    });

    const reversalLedger: CreditLedgerEntry[] = [];
    if (inv.creditAmount > 0 && inv.customerId) {
      const currentBal = getCustomerBalance(inv.customerId);
      reversalLedger.push({
        id: makeId('cle'),
        shopId: resolvedShopId,
        customerId: inv.customerId,
        invoiceId: inv.id,
        reference: `REV-${inv.invoiceNo}`,
        type: 'reversal',
        amount: -inv.creditAmount,
        resultingBalance: round2(currentBal - inv.creditAmount),
        note: `Void reversal of ${inv.invoiceNo}: ${reason}`,
        actorId: activeUser!.id,
        actorName: activeUser!.name,
        occurredAt: nowIso,
      });
    }

    const voidedInv: Invoice = {
      ...inv,
      status: 'voided',
      voidReason: reason.trim(),
      voidedAt: nowIso,
      voidedBy: activeUser!.name,
    };

    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        products: updatedProducts,
        invoices: prev.invoices.map((i) => (i.id === inv.id ? voidedInv : i)),
        stockMovements: [...reversingMovements, ...prev.stockMovements],
        creditLedgerEntries: [...prev.creditLedgerEntries, ...reversalLedger],
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'invoice:void',
        entityType: 'Invoice',
        entityRef: inv.invoiceNo,
        summary: `Voided invoice ${inv.invoiceNo} (₹${inv.grandTotal.toFixed(2)}) and reversed stock/credit`,
        beforeValue: 'completed',
        afterValue: 'voided',
        reason: reason.trim(),
        outcome: 'success',
      });
      return next;
    });

    return { ok: true, data: voidedInv };
  };

  // Products & Categories
  const saveProduct = (
    payload: Omit<Product, 'id' | 'shopId' | 'updatedAt'> & { id?: string }
  ): ActionResult<Product> => {
    const isEdit = Boolean(payload.id);
    const authCheck = verifySessionAndPerm(isEdit ? 'product:update' : 'product:create');
    if (!authCheck.ok) return authCheck as ActionResult<Product>;

    if (!payload.name.trim() || !payload.productCode.trim()) {
      return { ok: false, code: 'VALIDATION', error: 'Product ID/SKU and Product Name are required.' };
    }
    if (payload.sellingPrice < 0 || Number.isNaN(payload.sellingPrice)) {
      return { ok: false, code: 'VALIDATION', error: 'Selling price cannot be negative.' };
    }
    if (payload.lowStockThreshold < 0 || payload.stockQty < 0) {
      return { ok: false, code: 'VALIDATION', error: 'Stock quantity and low-stock threshold must be non-negative.' };
    }

    const dupCode = db.products.find(
      (p) =>
        p.shopId === resolvedShopId &&
        p.productCode.toLowerCase() === payload.productCode.trim().toLowerCase() &&
        p.id !== payload.id
    );
    if (dupCode) {
      return {
        ok: false,
        code: 'CONFLICT',
        error: `Product ID "${payload.productCode}" already exists in this shop.`,
      };
    }

    const nowIso = new Date().toISOString();

    if (isEdit) {
      const existing = db.products.find((p) => p.id === payload.id && p.shopId === resolvedShopId);
      if (!existing) return { ok: false, code: 'NOT_FOUND', error: 'Product not found.' };

      if (
        (existing.sellingPrice !== payload.sellingPrice || existing.taxSlab !== payload.taxSlab) &&
        !can('product:price_edit')
      ) {
        return {
          ok: false,
          code: 'DENIED',
          error: 'Unauthorized: only Owners or Managers can modify product prices or tax slabs.',
        };
      }

      const updated: Product = {
        ...existing,
        ...payload,
        productCode: payload.productCode.trim(),
        name: payload.name.trim(),
        barcode: payload.barcode.trim(),
        updatedAt: nowIso,
      };

      setDb((prev) => {
        const next: TenantDatabaseState = {
          ...prev,
          products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
          auditEvents: [...prev.auditEvents],
        };
        if (existing.sellingPrice !== updated.sellingPrice || existing.taxSlab !== updated.taxSlab) {
          appendAudit(next, {
            action: 'product:price_tax_update',
            entityType: 'Product',
            entityRef: updated.productCode,
            summary: `Updated price/tax for ${updated.name}`,
            beforeValue: `₹${existing.sellingPrice} (${existing.taxSlab}% GST)`,
            afterValue: `₹${updated.sellingPrice} (${updated.taxSlab}% GST)`,
            outcome: 'success',
          });
        }
        return next;
      });
      return { ok: true, data: updated };
    }

    const created: Product = {
      ...payload,
      id: makeId('prd'),
      shopId: resolvedShopId,
      productCode: payload.productCode.trim(),
      name: payload.name.trim(),
      barcode: payload.barcode.trim(),
      updatedAt: nowIso,
    };

    const openingMovement: StockMovement | null =
      created.stockQty > 0
        ? {
            id: makeId('sm'),
            shopId: resolvedShopId,
            productId: created.id,
            productNameSnapshot: created.name,
            type: 'opening_stock',
            qtyDelta: created.stockQty,
            beforeQty: 0,
            afterQty: created.stockQty,
            referenceType: 'system',
            referenceId: created.productCode,
            reason: 'Opening stock on product creation',
            actorId: activeUser!.id,
            actorName: activeUser!.name,
            occurredAt: nowIso,
          }
        : null;

    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        products: [created, ...prev.products],
        stockMovements: openingMovement
          ? [openingMovement, ...prev.stockMovements]
          : prev.stockMovements,
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'product:create',
        entityType: 'Product',
        entityRef: created.productCode,
        summary: `Created product ${created.name} at ₹${created.sellingPrice}`,
        outcome: 'success',
      });
      return next;
    });

    return { ok: true, data: created };
  };

  const toggleProductActive = (productId: string): ActionResult<Product> => {
    const authCheck = verifySessionAndPerm('product:deactivate');
    if (!authCheck.ok) return authCheck as ActionResult<Product>;
    const existing = db.products.find((p) => p.id === productId && p.shopId === resolvedShopId);
    if (!existing) return { ok: false, code: 'NOT_FOUND', error: 'Product not found.' };

    const updated: Product = { ...existing, active: !existing.active, updatedAt: new Date().toISOString() };
    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        products: prev.products.map((p) => (p.id === productId ? updated : p)),
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: updated.active ? 'product:reactivate' : 'product:deactivate',
        entityType: 'Product',
        entityRef: updated.productCode,
        summary: `${updated.active ? 'Reactivated' : 'Deactivated'} ${updated.name}`,
        beforeValue: existing.active ? 'active' : 'inactive',
        afterValue: updated.active ? 'active' : 'inactive',
        outcome: 'success',
      });
      return next;
    });
    return { ok: true, data: updated };
  };

  const saveCategory = (name: string, description?: string, id?: string): ActionResult<Category> => {
    const authCheck = verifySessionAndPerm('category:manage');
    if (!authCheck.ok) return authCheck as ActionResult<Category>;
    const trimmed = name.trim();
    if (!trimmed) return { ok: false, code: 'VALIDATION', error: 'Category name is required.' };
    const dup = db.categories.find(
      (c) => c.shopId === resolvedShopId && c.name.toLowerCase() === trimmed.toLowerCase() && c.id !== id
    );
    if (dup) return { ok: false, code: 'CONFLICT', error: `Category "${trimmed}" already exists.` };

    if (id) {
      const updated: Category = { id, shopId: resolvedShopId, name: trimmed, description: description?.trim() };
      setDb((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? updated : c)),
      }));
      return { ok: true, data: updated };
    }
    const created: Category = { id: makeId('cat'), shopId: resolvedShopId, name: trimmed, description: description?.trim() };
    setDb((prev) => ({ ...prev, categories: [...prev.categories, created] }));
    return { ok: true, data: created };
  };

  // Customers & Udhaar
  const saveCustomer = (
    payload: Omit<Customer, 'id' | 'shopId' | 'createdAt'> & { id?: string }
  ): ActionResult<Customer> => {
    const authCheck = verifySessionAndPerm(payload.id ? 'customer:update' : 'customer:create');
    if (!authCheck.ok) return authCheck as ActionResult<Customer>;

    if (!payload.name.trim()) return { ok: false, code: 'VALIDATION', error: 'Customer name is required.' };
    const cleanPhone = payload.phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      return { ok: false, code: 'VALIDATION', error: 'Valid 10-digit mobile number is required.' };
    }

    const dupPhone = db.customers.find(
      (c) => c.shopId === resolvedShopId && c.phone === cleanPhone && c.id !== payload.id
    );
    if (dupPhone && activeShop?.settings.duplicatePhonePolicy === 'block') {
      return {
        ok: false,
        code: 'CONFLICT',
        error: `A customer with mobile ${cleanPhone} (${dupPhone.name}) already exists.`,
      };
    }

    if (payload.id) {
      const existing = db.customers.find((c) => c.id === payload.id && c.shopId === resolvedShopId);
      if (!existing) return { ok: false, code: 'NOT_FOUND', error: 'Customer not found.' };
      const updated: Customer = { ...existing, ...payload, name: payload.name.trim(), phone: cleanPhone };
      setDb((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === updated.id ? updated : c)),
      }));
      return { ok: true, data: updated };
    }

    const created: Customer = {
      ...payload,
      id: makeId('cust'),
      shopId: resolvedShopId,
      name: payload.name.trim(),
      phone: cleanPhone,
      createdAt: new Date().toISOString(),
    };
    setDb((prev) => ({ ...prev, customers: [created, ...prev.customers] }));
    return { ok: true, data: created };
  };

  const toggleCustomerActive = (customerId: string): ActionResult<Customer> => {
    const authCheck = verifySessionAndPerm('customer:deactivate');
    if (!authCheck.ok) return authCheck as ActionResult<Customer>;
    const existing = db.customers.find((c) => c.id === customerId && c.shopId === resolvedShopId);
    if (!existing) return { ok: false, code: 'NOT_FOUND', error: 'Customer not found.' };

    const updated: Customer = { ...existing, active: !existing.active };
    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        customers: prev.customers.map((c) => (c.id === customerId ? updated : c)),
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: updated.active ? 'customer:reactivate' : 'customer:deactivate',
        entityType: 'Customer',
        entityRef: updated.name,
        summary: `${updated.active ? 'Reactivated' : 'Deactivated'} customer ${updated.name} (ledger history preserved)`,
        outcome: 'success',
      });
      return next;
    });
    return { ok: true, data: updated };
  };

  const recordRepayment = (payload: {
    customerId: string;
    amount: number;
    method: 'cash' | 'upi' | 'card';
    note?: string;
  }): ActionResult<{ payment: Payment; entry: CreditLedgerEntry; customer: Customer }> => {
    const authCheck = verifySessionAndPerm('credit:repay');
    if (!authCheck.ok) {
      return authCheck as ActionResult<{ payment: Payment; entry: CreditLedgerEntry; customer: Customer }>;
    }
    const customer = db.customers.find((c) => c.id === payload.customerId && c.shopId === resolvedShopId);
    if (!customer) return { ok: false, code: 'NOT_FOUND', error: 'Customer not found.' };

    const amount = round2(payload.amount);
    if (amount <= 0 || Number.isNaN(amount)) {
      return { ok: false, code: 'VALIDATION', error: 'Repayment amount must be positive.' };
    }

    const currentBal = getCustomerBalance(customer.id);
    if (amount > currentBal && !activeShop?.settings.allowAdvanceCredit) {
      return {
        ok: false,
        code: 'VALIDATION',
        error: `Repayment of ₹${amount.toFixed(2)} exceeds outstanding balance (₹${currentBal.toFixed(2)}). Advance credit is disabled in shop settings.`,
      };
    }

    const nowIso = new Date().toISOString();
    const ref = `REP-${Math.floor(1000 + Math.random() * 9000)}`;
    const payment: Payment = {
      id: makeId('pay'),
      shopId: resolvedShopId,
      customerId: customer.id,
      method: payload.method,
      amount,
      kind: 'credit_repayment',
      reference: ref,
      occurredAt: nowIso,
      actorId: activeUser!.id,
      actorName: activeUser!.name,
    };

    const resultingBalance = round2(currentBal - amount);
    const entry: CreditLedgerEntry = {
      id: makeId('cle'),
      shopId: resolvedShopId,
      customerId: customer.id,
      paymentId: payment.id,
      reference: ref,
      type: 'repayment',
      amount: -amount,
      resultingBalance,
      paymentMethod: payload.method,
      note: payload.note?.trim() || `${payload.method.toUpperCase()} repayment`,
      actorId: activeUser!.id,
      actorName: activeUser!.name,
      occurredAt: nowIso,
    };

    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        payments: [payment, ...prev.payments],
        creditLedgerEntries: [...prev.creditLedgerEntries, entry],
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'credit:repayment',
        entityType: 'Customer',
        entityRef: customer.name,
        summary: `Recorded ₹${amount.toFixed(2)} ${payload.method.toUpperCase()} repayment (${ref})`,
        beforeValue: `₹${currentBal.toFixed(2)}`,
        afterValue: `₹${resultingBalance.toFixed(2)}`,
        reason: payload.note?.trim() || 'Customer udhaar repayment',
        outcome: 'success',
      });
      return next;
    });

    return { ok: true, data: { payment, entry, customer } };
  };

  // Inventory adjustment
  const adjustStock = (payload: { productId: string; newQty: number; reason: string }): ActionResult<Product> => {
    const authCheck = verifySessionAndPerm('stock:adjust');
    if (!authCheck.ok) return authCheck as ActionResult<Product>;
    if (payload.newQty < 0 || !Number.isInteger(payload.newQty)) {
      return { ok: false, code: 'VALIDATION', error: 'Adjusted stock quantity must be a non-negative integer.' };
    }
    if (!payload.reason.trim()) {
      return { ok: false, code: 'VALIDATION', error: 'A reason is required for manual stock adjustments.' };
    }
    const product = db.products.find((p) => p.id === payload.productId && p.shopId === resolvedShopId);
    if (!product) return { ok: false, code: 'NOT_FOUND', error: 'Product not found.' };

    const delta = payload.newQty - product.stockQty;
    if (delta === 0) {
      return { ok: false, code: 'VALIDATION', error: 'New quantity matches current stock.' };
    }

    const nowIso = new Date().toISOString();
    const updated: Product = { ...product, stockQty: payload.newQty, updatedAt: nowIso };
    const movement: StockMovement = {
      id: makeId('sm'),
      shopId: resolvedShopId,
      productId: product.id,
      productNameSnapshot: product.name,
      type: 'manual_adjustment',
      qtyDelta: delta,
      beforeQty: product.stockQty,
      afterQty: payload.newQty,
      referenceType: 'adjustment',
      referenceId: `ADJ-${Math.floor(100 + Math.random() * 900)}`,
      reason: payload.reason.trim(),
      actorId: activeUser!.id,
      actorName: activeUser!.name,
      occurredAt: nowIso,
    };

    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        products: prev.products.map((p) => (p.id === product.id ? updated : p)),
        stockMovements: [movement, ...prev.stockMovements],
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'stock:adjust',
        entityType: 'Product',
        entityRef: product.productCode,
        summary: `Adjusted ${product.name} (${delta > 0 ? `+${delta}` : delta} units)`,
        beforeValue: String(product.stockQty),
        afterValue: String(payload.newQty),
        reason: payload.reason.trim(),
        outcome: 'success',
      });
      return next;
    });

    return { ok: true, data: updated };
  };

  // Suppliers & Purchases
  const saveSupplier = (payload: Omit<Supplier, 'id' | 'shopId'> & { id?: string }): ActionResult<Supplier> => {
    const authCheck = verifySessionAndPerm('supplier:manage');
    if (!authCheck.ok) return authCheck as ActionResult<Supplier>;
    if (!payload.name.trim() || !payload.phone.trim()) {
      return { ok: false, code: 'VALIDATION', error: 'Supplier name and phone are required.' };
    }
    if (payload.id) {
      const updated: Supplier = { ...payload, id: payload.id, shopId: resolvedShopId };
      setDb((prev) => ({
        ...prev,
        suppliers: prev.suppliers.map((s) => (s.id === updated.id ? updated : s)),
      }));
      return { ok: true, data: updated };
    }
    const created: Supplier = { ...payload, id: makeId('sup'), shopId: resolvedShopId };
    setDb((prev) => ({ ...prev, suppliers: [created, ...prev.suppliers] }));
    return { ok: true, data: created };
  };

  const toggleSupplierActive = (supplierId: string): ActionResult<Supplier> => {
    const authCheck = verifySessionAndPerm('supplier:manage');
    if (!authCheck.ok) return authCheck as ActionResult<Supplier>;
    const existing = db.suppliers.find((s) => s.id === supplierId && s.shopId === resolvedShopId);
    if (!existing) return { ok: false, code: 'NOT_FOUND', error: 'Supplier not found.' };
    const updated: Supplier = { ...existing, active: !existing.active };
    setDb((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) => (s.id === supplierId ? updated : s)),
    }));
    return { ok: true, data: updated };
  };

  const createPurchase = (payload: {
    supplierId: string;
    lines: { productId: string; orderedQty: number; unitCost: number }[];
    notes?: string;
  }): ActionResult<Purchase> => {
    const authCheck = verifySessionAndPerm('purchase:create');
    if (!authCheck.ok) return authCheck as ActionResult<Purchase>;
    const supplier = db.suppliers.find((s) => s.id === payload.supplierId && s.shopId === resolvedShopId);
    if (!supplier) return { ok: false, code: 'NOT_FOUND', error: 'Supplier not found.' };
    if (payload.lines.length === 0) {
      return { ok: false, code: 'VALIDATION', error: 'Add at least one product line to the purchase order.' };
    }

    const purchaseLines: PurchaseLine[] = [];
    let totalCost = 0;
    for (const l of payload.lines) {
      if (l.orderedQty <= 0 || l.unitCost < 0) {
        return { ok: false, code: 'VALIDATION', error: 'Ordered quantity must be positive and cost non-negative.' };
      }
      const product = db.products.find((p) => p.id === l.productId && p.shopId === resolvedShopId);
      if (!product) return { ok: false, code: 'NOT_FOUND', error: 'Product not found.' };
      totalCost = round2(totalCost + l.orderedQty * l.unitCost);
      purchaseLines.push({
        productId: product.id,
        productNameSnapshot: product.name,
        orderedQty: l.orderedQty,
        receivedQty: 0,
        unitCost: l.unitCost,
      });
    }

    const purchase: Purchase = {
      id: makeId('pur'),
      shopId: resolvedShopId,
      purchaseNo: `PO-26-${String(db.purchases.filter((p) => p.shopId === resolvedShopId).length + 43).padStart(3, '0')}`,
      supplierId: supplier.id,
      supplierNameSnapshot: supplier.name,
      lines: purchaseLines,
      totalCost,
      status: 'draft',
      notes: payload.notes?.trim(),
      createdAt: new Date().toISOString(),
      actorName: activeUser!.name,
    };

    // FR-PUR-02: Draft purchase does NOT change stock
    setDb((prev) => ({ ...prev, purchases: [purchase, ...prev.purchases] }));
    return { ok: true, data: purchase };
  };

  const receivePurchase = (
    purchaseId: string,
    receivedLines: { productId: string; receivedQty: number }[]
  ): ActionResult<Purchase> => {
    const authCheck = verifySessionAndPerm('purchase:receive');
    if (!authCheck.ok) return authCheck as ActionResult<Purchase>;
    const po = db.purchases.find((p) => p.id === purchaseId && p.shopId === resolvedShopId);
    if (!po) return { ok: false, code: 'NOT_FOUND', error: 'Purchase record not found.' };
    if (po.status !== 'draft') {
      return { ok: false, code: 'CONFLICT', error: `Purchase ${po.purchaseNo} is already ${po.status}. Duplicate receipt blocked.` };
    }

    const nowIso = new Date().toISOString();
    const newMovements: StockMovement[] = [];
    let finalTotalCost = 0;

    const updatedLines: PurchaseLine[] = po.lines.map((line) => {
      const match = receivedLines.find((r) => r.productId === line.productId);
      const qty = Math.max(0, Math.floor(match ? match.receivedQty : line.orderedQty));
      finalTotalCost = round2(finalTotalCost + qty * line.unitCost);
      return { ...line, receivedQty: qty };
    });

    const updatedProducts = db.products.map((p) => {
      if (p.shopId !== resolvedShopId) return p;
      const recLine = updatedLines.find((l) => l.productId === p.id);
      if (!recLine || recLine.receivedQty <= 0) return p;
      const afterQty = p.stockQty + recLine.receivedQty;
      newMovements.push({
        id: makeId('sm'),
        shopId: resolvedShopId,
        productId: p.id,
        productNameSnapshot: p.name,
        type: 'purchase_receipt',
        qtyDelta: recLine.receivedQty,
        beforeQty: p.stockQty,
        afterQty,
        referenceType: 'purchase',
        referenceId: po.purchaseNo,
        reason: `Received from ${po.supplierNameSnapshot}`,
        actorId: activeUser!.id,
        actorName: activeUser!.name,
        occurredAt: nowIso,
      });
      return { ...p, stockQty: afterQty, costPrice: recLine.unitCost, updatedAt: nowIso };
    });

    const receivedPo: Purchase = {
      ...po,
      lines: updatedLines,
      totalCost: finalTotalCost,
      status: 'received',
      receivedAt: nowIso,
    };

    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        products: updatedProducts,
        purchases: prev.purchases.map((p) => (p.id === po.id ? receivedPo : p)),
        stockMovements: [...newMovements, ...prev.stockMovements],
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'purchase:receive',
        entityType: 'Purchase',
        entityRef: po.purchaseNo,
        summary: `Confirmed purchase receipt ${po.purchaseNo} from ${po.supplierNameSnapshot} (₹${finalTotalCost.toFixed(2)})`,
        outcome: 'success',
      });
      return next;
    });

    return { ok: true, data: receivedPo };
  };

  const cancelPurchase = (purchaseId: string): ActionResult<Purchase> => {
    const authCheck = verifySessionAndPerm('purchase:create');
    if (!authCheck.ok) return authCheck as ActionResult<Purchase>;
    const po = db.purchases.find((p) => p.id === purchaseId && p.shopId === resolvedShopId);
    if (!po) return { ok: false, code: 'NOT_FOUND', error: 'Purchase not found.' };
    if (po.status !== 'draft') return { ok: false, code: 'CONFLICT', error: 'Only draft purchases can be cancelled.' };
    const updated: Purchase = { ...po, status: 'cancelled' };
    setDb((prev) => ({
      ...prev,
      purchases: prev.purchases.map((p) => (p.id === po.id ? updated : p)),
    }));
    return { ok: true, data: updated };
  };

  // Staff & Roles
  const inviteStaff = (payload: { name: string; email: string; phone: string; role: Role }): ActionResult<StaffInvitation> => {
    const authCheck = verifySessionAndPerm('staff:manage');
    if (!authCheck.ok) return authCheck as ActionResult<StaffInvitation>;

    const cleanEmail = payload.email.trim().toLowerCase();
    if (!payload.name.trim() || !cleanEmail) {
      return { ok: false, code: 'VALIDATION', error: 'Staff name and email are required.' };
    }
    const existingMember = staffMembers.find((s) => s.user.email.toLowerCase() === cleanEmail);
    const existingInvite = invitations.find((i) => i.email.toLowerCase() === cleanEmail && i.status === 'pending');
    if (existingMember || existingInvite) {
      return { ok: false, code: 'CONFLICT', error: `An active staff member or pending invite for ${cleanEmail} already exists.` };
    }

    const inv: StaffInvitation = {
      id: makeId('invt'),
      shopId: resolvedShopId,
      name: payload.name.trim(),
      email: cleanEmail,
      phone: payload.phone.trim(),
      role: payload.role,
      token: `INV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      expiresAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      status: 'pending',
    };

    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        invitations: [inv, ...prev.invitations],
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'staff:invite',
        entityType: 'Invitation',
        entityRef: inv.email,
        summary: `Invited ${inv.name} (${inv.email}) as ${inv.role}`,
        outcome: 'success',
      });
      return next;
    });

    return { ok: true, data: inv };
  };

  const acceptInvitationDemo = (invitationId: string): ActionResult => {
    const authCheck = verifySessionAndPerm('staff:manage');
    if (!authCheck.ok) return authCheck;
    const inv = db.invitations.find((i) => i.id === invitationId && i.shopId === resolvedShopId);
    if (!inv || inv.status !== 'pending') return { ok: false, error: 'Invitation not valid or already used.' };

    const newUserId = makeId('usr');
    const newUser: User = {
      id: newUserId,
      name: inv.name,
      email: inv.email,
      phone: inv.phone || '9800000000',
      passwordHashLabel: 'staff123',
      status: 'active',
    };
    const newMem: Membership = {
      id: makeId('mem'),
      userId: newUserId,
      shopId: resolvedShopId,
      role: inv.role,
      status: 'active',
      invitedAt: new Date().toISOString(),
    };

    setDb((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      memberships: [...prev.memberships, newMem],
      invitations: prev.invitations.map((i) => (i.id === inv.id ? { ...i, status: 'accepted' } : i)),
    }));
    return { ok: true };
  };

  const updateStaffRole = (membershipId: string, newRole: Role): ActionResult => {
    const authCheck = verifySessionAndPerm('staff:manage');
    if (!authCheck.ok) return authCheck;
    const mem = db.memberships.find((m) => m.id === membershipId && m.shopId === resolvedShopId);
    if (!mem) return { ok: false, code: 'NOT_FOUND', error: 'Membership not found.' };
    if (mem.userId === activeUser?.id) {
      return { ok: false, code: 'VALIDATION', error: 'You cannot downgrade your own active owner role.' };
    }
    const targetUser = db.users.find((u) => u.id === mem.userId);
    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        memberships: prev.memberships.map((m) => (m.id === membershipId ? { ...m, role: newRole } : m)),
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'staff:role_change',
        entityType: 'Membership',
        entityRef: targetUser?.email || membershipId,
        summary: `Changed role for ${targetUser?.name || membershipId}`,
        beforeValue: mem.role,
        afterValue: newRole,
        outcome: 'success',
      });
      return next;
    });
    return { ok: true };
  };

  const toggleStaffStatus = (membershipId: string): ActionResult => {
    const authCheck = verifySessionAndPerm('staff:manage');
    if (!authCheck.ok) return authCheck;
    const mem = db.memberships.find((m) => m.id === membershipId && m.shopId === resolvedShopId);
    if (!mem) return { ok: false, code: 'NOT_FOUND', error: 'Membership not found.' };
    if (mem.userId === activeUser?.id) {
      return { ok: false, code: 'VALIDATION', error: 'You cannot deactivate your own active account.' };
    }
    const nextStatus = mem.status === 'active' ? 'deactivated' : 'active';
    const targetUser = db.users.find((u) => u.id === mem.userId);
    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        memberships: prev.memberships.map((m) => (m.id === membershipId ? { ...m, status: nextStatus } : m)),
        users: prev.users.map((u) => (u.id === mem.userId ? { ...u, status: nextStatus } : u)),
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: nextStatus === 'active' ? 'staff:activate' : 'staff:deactivate',
        entityType: 'User',
        entityRef: targetUser?.email || mem.userId,
        summary: `${nextStatus === 'active' ? 'Activated' : 'Deactivated'} staff account ${targetUser?.name}`,
        beforeValue: mem.status,
        afterValue: nextStatus,
        outcome: 'success',
      });
      return next;
    });
    return { ok: true };
  };

  // Settings, Subscription & Backup
  const updateShopSettings = (partial: Partial<ShopSettings>): ActionResult => {
    const authCheck = verifySessionAndPerm('settings:manage');
    if (!authCheck.ok) return authCheck;
    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        shops: prev.shops.map((s) =>
          s.id === resolvedShopId ? { ...s, settings: { ...s.settings, ...partial } } : s
        ),
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'settings:update',
        entityType: 'ShopSettings',
        entityRef: resolvedShopId,
        summary: `Updated shop/tax configuration (${Object.keys(partial).join(', ')})`,
        outcome: 'success',
      });
      return next;
    });
    return { ok: true };
  };

  const updateSubscriptionPlan = (
    planCode: 'starter' | 'growth' | 'pro',
    status: 'active' | 'grace' | 'suspended' = 'active'
  ): ActionResult => {
    const authCheck = verifySessionAndPerm('settings:manage');
    if (!authCheck.ok) return authCheck;
    const planDetails: Record<'starter' | 'growth' | 'pro', { name: string; price: number }> = {
      starter: { name: 'Starter Kirana Plan', price: 499 },
      growth: { name: 'Growth Retail Plan', price: 999 },
      pro: { name: 'Pro Multi-Staff Plan', price: 1999 },
    };
    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        subscriptions: prev.subscriptions.map((sub) =>
          sub.shopId === resolvedShopId
            ? {
                ...sub,
                planCode,
                planName: planDetails[planCode].name,
                priceMonthlyInr: planDetails[planCode].price,
                status,
              }
            : sub
        ),
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'subscription:update',
        entityType: 'Subscription',
        entityRef: resolvedShopId,
        summary: `Updated subscription to ${planDetails[planCode].name} (${status})`,
        outcome: 'success',
      });
      return next;
    });
    return { ok: true };
  };

  const triggerBackup = (): ActionResult<BackupRecord> => {
    const authCheck = verifySessionAndPerm('backup:manage');
    if (!authCheck.ok) return authCheck as ActionResult<BackupRecord>;

    const count =
      products.length + customers.length + invoices.length + creditLedgerEntries.length + stockMovements.length;
    const bkp: BackupRecord = {
      id: makeId('bkp'),
      shopId: resolvedShopId,
      timestamp: new Date().toISOString(),
      status: 'completed',
      storageRef: `s3://sms-backups-ap-south/${resolvedShopId}/manual-${Date.now()}.enc`,
      recordCount: count,
      triggeredBy: activeUser!.name,
      note: 'Manual encrypted snapshot',
    };

    setDb((prev) => {
      const next: TenantDatabaseState = {
        ...prev,
        backups: [bkp, ...prev.backups],
        auditEvents: [...prev.auditEvents],
      };
      appendAudit(next, {
        action: 'backup:created',
        entityType: 'BackupRecord',
        entityRef: bkp.id,
        summary: `Triggered manual encrypted shop backup (${count} records)`,
        outcome: 'success',
      });
      return next;
    });
    return { ok: true, data: bkp };
  };

  const restoreFromBackup = (backupId: string): ActionResult => {
    const authCheck = verifySessionAndPerm('backup:manage');
    if (!authCheck.ok) return authCheck;
    const bkp = db.backups.find((b) => b.id === backupId && b.shopId === resolvedShopId);
    if (!bkp) return { ok: false, code: 'NOT_FOUND', error: 'Backup record not found.' };

    setDb((prev) => {
      const next: TenantDatabaseState = { ...prev, auditEvents: [...prev.auditEvents] };
      appendAudit(next, {
        action: 'backup:restore_verified',
        entityType: 'BackupRecord',
        entityRef: bkp.id,
        summary: `Executed controlled restore verification from ${bkp.storageRef}`,
        outcome: 'success',
      });
      return next;
    });
    return { ok: true };
  };

  const testCrossTenantAccess = (foreignRecordId: string): ActionResult => {
    // Demonstrates Architecture §3 Tenant Isolation:
    // Even if a user supplies a valid record ID from Shop B (e.g., inv_shopb_901 or prd_shopb_1),
    // the tenant-scoped repository filters by resolvedShopId and returns Not Found / Access Denied.
    const foundInOwnShop =
      db.invoices.find((i) => i.id === foreignRecordId && i.shopId === resolvedShopId) ||
      db.products.find((p) => p.id === foreignRecordId && p.shopId === resolvedShopId);

    if (foundInOwnShop) {
      return { ok: true, data: foundInOwnShop };
    }

    setDb((prev) => {
      const next: TenantDatabaseState = { ...prev, auditEvents: [...prev.auditEvents] };
      appendAudit(next, {
        action: 'security:tenant_isolation_blocked',
        entityType: 'TenantBoundary',
        entityRef: foreignRecordId,
        summary: `Blocked cross-tenant read attempt for record ID "${foreignRecordId}" outside shop ${resolvedShopId}`,
        outcome: 'denied',
      });
      return next;
    });

    return {
      ok: false,
      code: 'NOT_FOUND',
      error: `404 Not Found / Access Denied: Record "${foreignRecordId}" does not belong to your active shop tenant (${resolvedShopId}).`,
    };
  };

  const resetDemoDatabase = () => {
    localStorage.removeItem(STORAGE_KEY);
    setDb(SEED_STATE);
  };

  return (
    <StoreContext.Provider
      value={{
        session,
        activeUser,
        activeMembership,
        activeShop,
        activeSubscription,
        categories,
        products,
        customers,
        invoices,
        payments,
        creditLedgerEntries,
        stockMovements,
        suppliers,
        purchases,
        staffMembers,
        invitations,
        auditEvents,
        backups,
        can,
        getCustomerBalance,
        getCustomerLedger,
        signIn,
        quickSignInByRole,
        signOut,
        lockSession,
        unlockSession,
        simulateSessionExpiry,
        commitBill,
        lookupInvoiceByIdempotencyKey,
        markWhatsAppShare,
        voidInvoice,
        saveProduct,
        toggleProductActive,
        saveCategory,
        saveCustomer,
        toggleCustomerActive,
        recordRepayment,
        adjustStock,
        saveSupplier,
        toggleSupplierActive,
        createPurchase,
        receivePurchase,
        cancelPurchase,
        inviteStaff,
        acceptInvitationDemo,
        updateStaffRole,
        toggleStaffStatus,
        updateShopSettings,
        updateSubscriptionPlan,
        triggerBackup,
        restoreFromBackup,
        testCrossTenantAccess,
        resetDemoDatabase,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
