import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export interface PurchaseLineAttrs {
  productId: string;
  productNameSnapshot: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
}

export interface PurchaseAttrs {
  _id: string;
  shopId: string;
  purchaseNo: string;
  supplierId: string;
  supplierNameSnapshot: string;
  lines: PurchaseLineAttrs[];
  totalCost: number;
  status: 'draft' | 'received' | 'cancelled';
  notes?: string;
  createdAt: Date;
  receivedAt?: Date;
  actorName: string;
}

export type PurchaseDocument = HydratedDocument<PurchaseAttrs>;

const purchaseLineSchema = new Schema<PurchaseLineAttrs>(
  {
    productId: { type: String, required: true },
    productNameSnapshot: { type: String, required: true },
    orderedQty: { type: Number, required: true, min: 1 },
    receivedQty: { type: Number, required: true, min: 0, default: 0 },
    unitCost: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const purchaseSchema = new Schema<PurchaseAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    purchaseNo: { type: String, required: true },
    supplierId: { type: String, required: true },
    supplierNameSnapshot: { type: String, required: true },
    lines: { type: [purchaseLineSchema], required: true },
    totalCost: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['draft', 'received', 'cancelled'], default: 'draft', required: true },
    notes: { type: String, trim: true },
    createdAt: { type: Date, default: () => new Date(), required: true },
    receivedAt: { type: Date },
    actorName: { type: String, required: true },
  },
  { ...baseSchemaOptions() }
);

purchaseSchema.index({ shopId: 1, purchaseNo: 1 }, { unique: true });
purchaseSchema.index({ shopId: 1, createdAt: -1 });

export const PurchaseModel = mongoose.model<PurchaseAttrs>('Purchase', purchaseSchema);
