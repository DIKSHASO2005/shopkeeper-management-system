import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { PaymentMethod, TaxPolicyMode, TaxSlab } from '../constants/domain.js';
import { baseSchemaOptions } from './schemaOptions.js';

export interface InvoiceLineAttrs {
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

export interface InvoiceAttrs {
  _id: string;
  shopId: string;
  invoiceNo: string;
  idempotencyKey: string;
  customerId?: string;
  customerNameSnapshot: string;
  customerPhoneSnapshot?: string;
  lines: InvoiceLineAttrs[];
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
  voidedAt?: Date;
  voidedBy?: string;
  cashierId: string;
  cashierName: string;
  createdAt: Date;
  whatsappShareStatus?: 'not_shared' | 'share_opened' | 'share_cancelled';
}

export type InvoiceDocument = HydratedDocument<InvoiceAttrs>;

const invoiceLineSchema = new Schema<InvoiceLineAttrs>(
  {
    id: { type: String, required: true },
    shopId: { type: String, required: true },
    invoiceId: { type: String, required: true },
    productId: { type: String, required: true },
    productCodeSnapshot: { type: String, required: true },
    productNameSnapshot: { type: String, required: true },
    unitSnapshot: { type: String, required: true },
    qty: { type: Number, required: true, min: 1 },
    unitPriceSnapshot: { type: Number, required: true, min: 0 },
    taxSlabSnapshot: { type: Number, enum: [0, 5, 12, 18], required: true },
    lineSubtotal: { type: Number, required: true, min: 0 },
    taxAmount: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const invoiceSchema = new Schema<InvoiceAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    invoiceNo: { type: String, required: true },
    idempotencyKey: { type: String, required: true },
    customerId: { type: String },
    customerNameSnapshot: { type: String, required: true },
    customerPhoneSnapshot: { type: String },
    lines: { type: [invoiceLineSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, required: true, min: 0, max: 100 },
    discountAmount: { type: Number, required: true, min: 0 },
    discountActorName: { type: String },
    cgstAmount: { type: Number, required: true, min: 0 },
    sgstAmount: { type: Number, required: true, min: 0 },
    taxTotal: { type: Number, required: true, min: 0 },
    taxModeSnapshot: { type: String, enum: ['inclusive', 'exclusive'], required: true },
    grandTotal: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, required: true, min: 0 },
    creditAmount: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ['cash', 'upi', 'card', 'credit', 'partial'], required: true },
    status: { type: String, enum: ['completed', 'voided'], default: 'completed', required: true },
    voidReason: { type: String },
    voidedAt: { type: Date },
    voidedBy: { type: String },
    cashierId: { type: String, required: true },
    cashierName: { type: String, required: true },
    createdAt: { type: Date, default: () => new Date(), required: true },
    whatsappShareStatus: {
      type: String,
      enum: ['not_shared', 'share_opened', 'share_cancelled'],
      default: 'not_shared',
    },
  },
  { ...baseSchemaOptions() }
);

invoiceSchema.index({ shopId: 1, invoiceNo: 1 }, { unique: true });
invoiceSchema.index({ shopId: 1, idempotencyKey: 1 }, { unique: true });
invoiceSchema.index({ shopId: 1, createdAt: -1 });
invoiceSchema.index({ shopId: 1, customerId: 1, createdAt: -1 });

export const InvoiceModel = mongoose.model<InvoiceAttrs>('Invoice', invoiceSchema);
