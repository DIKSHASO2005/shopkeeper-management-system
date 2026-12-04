import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export interface CreditLedgerEntryAttrs {
  _id: string;
  shopId: string;
  customerId: string;
  invoiceId?: string;
  paymentId?: string;
  reference: string;
  type: 'credit_charge' | 'repayment' | 'reversal';
  amount: number;
  resultingBalance: number;
  paymentMethod?: 'cash' | 'upi' | 'card';
  note?: string;
  actorId: string;
  actorName: string;
  occurredAt: Date;
}

export type CreditLedgerEntryDocument = HydratedDocument<CreditLedgerEntryAttrs>;

const creditLedgerEntrySchema = new Schema<CreditLedgerEntryAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    customerId: { type: String, required: true },
    invoiceId: { type: String },
    paymentId: { type: String },
    reference: { type: String, required: true },
    type: { type: String, enum: ['credit_charge', 'repayment', 'reversal'], required: true },
    amount: { type: Number, required: true },
    resultingBalance: { type: Number, required: true },
    paymentMethod: { type: String, enum: ['cash', 'upi', 'card'] },
    note: { type: String },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    occurredAt: { type: Date, default: () => new Date(), required: true },
  },
  { ...baseSchemaOptions() }
);

creditLedgerEntrySchema.index({ shopId: 1, customerId: 1, occurredAt: -1 });
creditLedgerEntrySchema.index({ shopId: 1, occurredAt: -1 });

export const CreditLedgerEntryModel = mongoose.model<CreditLedgerEntryAttrs>(
  'CreditLedgerEntry',
  creditLedgerEntrySchema
);
