import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export type StockMovementType =
  | 'opening_stock'
  | 'sale'
  | 'purchase_receipt'
  | 'manual_adjustment'
  | 'void_reversal';

export interface StockMovementAttrs {
  _id: string;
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
  occurredAt: Date;
}

export type StockMovementDocument = HydratedDocument<StockMovementAttrs>;

const stockMovementSchema = new Schema<StockMovementAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    productId: { type: String, required: true },
    productNameSnapshot: { type: String, required: true },
    type: {
      type: String,
      enum: ['opening_stock', 'sale', 'purchase_receipt', 'manual_adjustment', 'void_reversal'],
      required: true,
    },
    qtyDelta: { type: Number, required: true },
    beforeQty: { type: Number, required: true, min: 0 },
    afterQty: { type: Number, required: true, min: 0 },
    referenceType: {
      type: String,
      enum: ['invoice', 'purchase', 'adjustment', 'system'],
      required: true,
    },
    referenceId: { type: String, required: true },
    reason: { type: String },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    occurredAt: { type: Date, default: () => new Date(), required: true },
  },
  { ...baseSchemaOptions() }
);

stockMovementSchema.index({ shopId: 1, productId: 1, occurredAt: -1 });
stockMovementSchema.index({ shopId: 1, occurredAt: -1 });

export const StockMovementModel = mongoose.model<StockMovementAttrs>(
  'StockMovement',
  stockMovementSchema
);
