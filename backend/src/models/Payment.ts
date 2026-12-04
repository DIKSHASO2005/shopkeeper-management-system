import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export interface PaymentAttrs {
  _id: string;
  shopId: string;
  invoiceId?: string;
  customerId?: string;
  method: 'cash' | 'upi' | 'card';
  amount: number;
  kind: 'sale_payment' | 'credit_repayment';
  reference: string;
  occurredAt: Date;
  actorId: string;
  actorName: string;
}

export type PaymentDocument = HydratedDocument<PaymentAttrs>;

const paymentSchema = new Schema<PaymentAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    invoiceId: { type: String },
    customerId: { type: String },
    method: { type: String, enum: ['cash', 'upi', 'card'], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    kind: { type: String, enum: ['sale_payment', 'credit_repayment'], required: true },
    reference: { type: String, required: true },
    occurredAt: { type: Date, default: () => new Date(), required: true },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
  },
  { ...baseSchemaOptions() }
);

paymentSchema.index({ shopId: 1, occurredAt: -1 });
paymentSchema.index({ shopId: 1, customerId: 1, occurredAt: -1 });

export const PaymentModel = mongoose.model<PaymentAttrs>('Payment', paymentSchema);
