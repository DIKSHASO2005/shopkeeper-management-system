import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export interface SupplierAttrs {
  _id: string;
  shopId: string;
  name: string;
  contactName: string;
  phone: string;
  gstin?: string;
  address?: string;
  active: boolean;
}

export type SupplierDocument = HydratedDocument<SupplierAttrs>;

const supplierSchema = new Schema<SupplierAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    contactName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    gstin: { type: String, trim: true },
    address: { type: String, trim: true },
    active: { type: Boolean, default: true, required: true },
  },
  { ...baseSchemaOptions(), timestamps: true }
);

supplierSchema.index({ shopId: 1, active: 1, name: 1 });

export const SupplierModel = mongoose.model<SupplierAttrs>('Supplier', supplierSchema);
