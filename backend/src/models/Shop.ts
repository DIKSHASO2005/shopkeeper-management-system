import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { PrintFormat, Role, TaxPolicyMode } from '../constants/domain.js';
import { baseSchemaOptions } from './schemaOptions.js';

export interface ShopSettingsAttrs {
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

export interface ShopAttrs {
  _id: string;
  name: string;
  status: 'active' | 'suspended' | 'closed';
  settings: ShopSettingsAttrs;
}

export type ShopDocument = HydratedDocument<ShopAttrs>;

const shopSettingsSchema = new Schema<ShopSettingsAttrs>(
  {
    shopName: { type: String, required: true, trim: true },
    tagline: { type: String, default: '', trim: true },
    address: { type: String, default: '', trim: true },
    city: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    gstin: { type: String, default: '', trim: true },
    timezone: { type: String, default: 'Asia/Kolkata' },
    currencySymbol: { type: String, default: '₹' },
    invoicePrefix: { type: String, required: true, trim: true },
    nextInvoiceSeq: { type: Number, required: true, min: 1, default: 1001 },
    taxConfigured: { type: Boolean, default: false },
    taxMode: { type: String, enum: ['inclusive', 'exclusive'], default: 'inclusive' },
    printFormat: { type: String, enum: ['a4', 'thermal80'], default: 'thermal80' },
    allowGuestCashSales: { type: Boolean, default: true },
    allowAdvanceCredit: { type: Boolean, default: false },
    duplicatePhonePolicy: { type: String, enum: ['block', 'warn'], default: 'block' },
    roleDiscountLimits: {
      owner: { type: Number, default: 50, min: 0, max: 100 },
      manager: { type: Number, default: 15, min: 0, max: 100 },
      cashier: { type: Number, default: 5, min: 0, max: 100 },
      inventory: { type: Number, default: 0, min: 0, max: 100 },
    },
  },
  { _id: false }
);

const shopSchema = new Schema<ShopAttrs>(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    status: { type: String, enum: ['active', 'suspended', 'closed'], default: 'active', required: true },
    settings: { type: shopSettingsSchema, required: true },
  },
  { ...baseSchemaOptions(), timestamps: true }
);

export const ShopModel = mongoose.model<ShopAttrs>('Shop', shopSchema);
