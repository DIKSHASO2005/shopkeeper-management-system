import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { TaxSlab } from '../constants/domain.js';
import { baseSchemaOptions } from './schemaOptions.js';

export interface ProductAttrs {
  _id: string;
  shopId: string;
  productCode: string;
  productCodeLower: string;
  barcode: string;
  name: string;
  categoryId: string;
  unit: string;
  sellingPrice: number;
  costPrice?: number;
  taxSlab: TaxSlab;
  stockQty: number;
  lowStockThreshold: number;
  active: boolean;
  updatedAt: Date;
}

export type ProductDocument = HydratedDocument<ProductAttrs>;

const productSchema = new Schema<ProductAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    productCode: { type: String, required: true, trim: true },
    productCodeLower: { type: String, required: true, lowercase: true, trim: true },
    barcode: { type: String, default: '', trim: true },
    name: { type: String, required: true, trim: true },
    categoryId: { type: String, required: true },
    unit: { type: String, required: true, trim: true },
    sellingPrice: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, min: 0 },
    taxSlab: { type: Number, enum: [0, 5, 12, 18], required: true },
    stockQty: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, required: true, min: 0, default: 5 },
    active: { type: Boolean, default: true, required: true },
    updatedAt: { type: Date, default: () => new Date(), required: true },
  },
  { ...baseSchemaOptions() }
);

productSchema.index({ shopId: 1, productCodeLower: 1 }, { unique: true });
productSchema.index({ shopId: 1, active: 1, name: 1 });
productSchema.index({ shopId: 1, barcode: 1 });

export const ProductModel = mongoose.model<ProductAttrs>('Product', productSchema);
