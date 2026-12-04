import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { PlanCode, SubscriptionStatus } from '../constants/domain.js';
import { baseSchemaOptions } from './schemaOptions.js';

export interface SubscriptionAttrs {
  _id: string;
  shopId: string;
  planName: string;
  planCode: PlanCode;
  priceMonthlyInr: number;
  billingCycle: 'monthly' | 'annual';
  status: SubscriptionStatus;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  graceUntil?: Date;
}

export type SubscriptionDocument = HydratedDocument<SubscriptionAttrs>;

const subscriptionSchema = new Schema<SubscriptionAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true, ref: 'Shop' },
    planName: { type: String, required: true },
    planCode: { type: String, enum: ['starter', 'growth', 'pro'], required: true },
    priceMonthlyInr: { type: Number, required: true, min: 0 },
    billingCycle: { type: String, enum: ['monthly', 'annual'], default: 'monthly', required: true },
    status: { type: String, enum: ['active', 'grace', 'suspended'], default: 'active', required: true },
    currentPeriodStart: { type: Date, required: true },
    currentPeriodEnd: { type: Date, required: true },
    graceUntil: { type: Date },
  },
  { ...baseSchemaOptions(), timestamps: true }
);

subscriptionSchema.index({ shopId: 1 }, { unique: true });

export const SubscriptionModel = mongoose.model<SubscriptionAttrs>('Subscription', subscriptionSchema);
