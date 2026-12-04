import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export interface CustomerAttrs {
  _id: string;
  shopId: string;
  name: string;
  phone: string;
  address?: string;
  notes?: string;
  creditLimit: number;
  active: boolean;
  createdAt: Date;
}

export type CustomerDocument = HydratedDocument<CustomerAttrs>;

const customerSchema = new Schema<CustomerAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    notes: { type: String, trim: true },
    creditLimit: { type: Number, required: true, min: 0, default: 5000 },
    active: { type: Boolean, default: true, required: true },
    createdAt: { type: Date, default: () => new Date(), required: true },
  },
  { ...baseSchemaOptions() }
);

customerSchema.index({ shopId: 1, phone: 1 });
customerSchema.index({ shopId: 1, active: 1, name: 1 });

export const CustomerModel = mongoose.model<CustomerAttrs>('Customer', customerSchema);
