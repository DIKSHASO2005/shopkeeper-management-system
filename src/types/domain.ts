export type Role = 'owner' | 'manager' | 'cashier' | 'inventory';

export type Permission =
  | 'dashboard:view'
  | 'invoice:create'
  | 'invoice:read'
  | 'invoice:void'
  | 'product:read'
  | 'product:create'
  | 'product:update'
  | 'product:price_edit'
  | 'product:deactivate'
  | 'category:manage'
  | 'customer:read'
  | 'customer:create'
  | 'customer:update'
  | 'customer:deactivate'
  | 'credit:issue'
  | 'credit:repay'
  | 'stock:read'
  | 'stock:adjust'
  | 'supplier:manage'
  | 'purchase:create'
  | 'purchase:receive'
  | 'reports:view'
  | 'reports:export'
  | 'staff:manage'
  | 'audit:view'
  | 'settings:manage'
  | 'backup:manage';

export type TaxPolicyMode = 'inclusive' | 'exclusive';
export type TaxSlab = 0 | 5 | 12 | 18;
export type PrintFormat = 'a4' | 'thermal80';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'credit' | 'partial';
export type SubscriptionStatus = 'active' | 'grace' | 'suspended';

export interface ShopSettings {
  shopName: string;
  tagline: string;
  address: string;
  city: string;
  phone: string;
  gstin: string;
  timezone: string;
  currencySymbol: string;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  taxConfigured: boolean;
  taxMode: TaxPolicyMode;
  printFormat: PrintFormat;
  allowGuestCashSales: boolean;
  allowAdvanceCredit: boolean;
  duplicatePhonePolicy: 'block' | 'warn';
  roleDiscountLimits: Record<Role, number>;
}

export interface SubscriptionRecord {
  id: string;
  shopId: string;
  planName: string;
  planCode: 'starter' | 'growth' | 'pro';
  priceMonthlyInr: number;
  billingCycle: 'monthly' | 'annual';
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  graceUntil?: string;
}

export interface Shop {
  id: string;
  name: string;
  status: 'active' | 'suspended' | 'closed';
  settings: ShopSettings;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHashLabel: string; // display-safe credential hint for demo
  status: 'active' | 'deactivated';
}

export interface Membership {
  id: string;
  userId: string;
  shopId: string;
  role: Role;
  status: 'active' | 'deactivated';
  invitedAt: string;
}

export interface StaffInvitation {
  id: string;
  shopId: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  token: string;
  expiresAt: string;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
}

export interface Category {
  id: string;
  shopId: string;
  name: string;
  description?: string;
}

export interface Product {
  id: string;
  shopId: string;
  productCode: string; // unique product ID / SKU
  barcode: string;
  name: string;
  categoryId: string;
  unit: string; // e.g., "1 kg", "500 g", "1 L", "Pack"
  sellingPrice: number;
  costPrice?: number;
  taxSlab: TaxSlab;
  stockQty: number;
  lowStockThreshold: number;
  active: boolean;
  updatedAt: string;
}

export interface Customer {
  id: string;
  shopId: string;
  name: string;
  phone: string;
  address?: string;
  notes?: string;
  creditLimit: number;
  active: boolean;
  createdAt: string;
}

export interface InvoiceLine {
  id: string;
  shopId: string;
  invoiceId: string;
  productId: string;
  productCodeSnapshot: string;
  productNameSnapshot: string;
  unitSnapshot: string;
  qty: number;
  unitPriceSnapshot: number;
  taxSlabSnapshot: TaxSlab;
  lineSubtotal: number;
  taxAmount: number;
  lineTotal: number;
}

export interface Payment {
  id: string;
  shopId: string;
  invoiceId?: string;
  customerId?: string;
  method: 'cash' | 'upi' | 'card';
  amount: number;
  kind: 'sale_payment' | 'credit_repayment';
  reference: string;
  occurredAt: string;
  actorId: string;
  actorName: string;
}

export interface Invoice {
  id: string;
  shopId: string;
  invoiceNo: string;
  idempotencyKey: string;
  customerId?: string;
  customerNameSnapshot: string;
  customerPhoneSnapshot?: string;
  lines: InvoiceLine[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  discountActorName?: string;
  cgstAmount: number;
  sgstAmount: number;
  taxTotal: number;
  taxModeSnapshot: TaxPolicyMode;
  grandTotal: number;
  paidAmount: number;
  creditAmount: number;
  paymentMethod: PaymentMethod;
  status: 'completed' | 'voided';
  voidReason?: string;
  voidedAt?: string;
  voidedBy?: string;
  cashierId: string;
  cashierName: string;
  createdAt: string;
  whatsappShareStatus?: 'not_shared' | 'share_opened' | 'share_cancelled';
}

export interface CreditLedgerEntry {
  id: string;
  shopId: string;
  customerId: string;
  invoiceId?: string;
  paymentId?: string;
  reference: string;
  type: 'credit_charge' | 'repayment' | 'reversal';
  amount: number; // positive = increases debt, negative = decreases debt
  resultingBalance: number;
  paymentMethod?: 'cash' | 'upi' | 'card';
  note?: string;
  actorId: string;
  actorName: string;
  occurredAt: string;
}

export type StockMovementType =
  | 'opening_stock'
  | 'sale'
  | 'purchase_receipt'
  | 'manual_adjustment'
  | 'void_reversal';

export interface StockMovement {
  id: string;
  shopId: string;
  productId: string;
  productNameSnapshot: string;
  type: StockMovementType;
  qtyDelta: number;
  beforeQty: number;
  afterQty: number;
  referenceType: 'invoice' | 'purchase' | 'adjustment' | 'system';
  referenceId: string;
  reason?: string;
  actorId: string;
  actorName: string;
  occurredAt: string;
}

export interface Supplier {
  id: string;
  shopId: string;
  name: string;
  contactName: string;
  phone: string;
  gstin?: string;
  address?: string;
  active: boolean;
}

export interface PurchaseLine {
  productId: string;
  productNameSnapshot: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
}

export interface Purchase {
  id: string;
  shopId: string;
  purchaseNo: string;
  supplierId: string;
  supplierNameSnapshot: string;
  lines: PurchaseLine[];
  totalCost: number;
  status: 'draft' | 'received' | 'cancelled';
  notes?: string;
  createdAt: string;
  receivedAt?: string;
  actorName: string;
}

export interface AuditEvent {
  id: string;
  shopId: string;
  correlationId: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityRef: string;
  summary: string;
  beforeValue?: string;
  afterValue?: string;
  reason?: string;
  outcome: 'success' | 'denied' | 'failed';
  timestamp: string;
}

export interface BackupRecord {
  id: string;
  shopId: string;
  timestamp: string;
  status: 'completed' | 'failed';
  storageRef: string;
  recordCount: number;
  triggeredBy: string;
  note?: string;
}

export type NavSection =
  | 'dashboard'
  | 'pos'
  | 'invoices'
  | 'products'
  | 'customers'
  | 'inventory'
  | 'purchases'
  | 'reports'
  | 'staff'
  | 'settings';
