import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export interface CategoryAttrs {
  _id: string;
  shopId: string;
  name: string;
  nameLower: string;
  description?: string;
}

export type CategoryDocument = HydratedDocument<CategoryAttrs>;

const categorySchema = new Schema<CategoryAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    nameLower: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, trim: true },
  },
  { ...baseSchemaOptions(), timestamps: true }
);

categorySchema.index({ shopId: 1, nameLower: 1 }, { unique: true });

export const CategoryModel = mongoose.model<CategoryAttrs>('Category', categorySchema);
