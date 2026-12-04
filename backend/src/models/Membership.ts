import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { Role } from '../constants/domain.js';
import { baseSchemaOptions } from './schemaOptions.js';

export interface MembershipAttrs {
  _id: string;
  userId: string;
  shopId: string;
  role: Role;
  status: 'active' | 'deactivated';
  invitedAt: Date;
}

export type MembershipDocument = HydratedDocument<MembershipAttrs>;

const membershipSchema = new Schema<MembershipAttrs>(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true, ref: 'User' },
    shopId: { type: String, required: true, ref: 'Shop' },
    role: { type: String, enum: ['owner', 'manager', 'cashier', 'inventory'], required: true },
    status: { type: String, enum: ['active', 'deactivated'], default: 'active', required: true },
    invitedAt: { type: Date, default: () => new Date(), required: true },
  },
  { ...baseSchemaOptions(), timestamps: true }
);

membershipSchema.index({ userId: 1, shopId: 1 }, { unique: true });
membershipSchema.index({ shopId: 1, status: 1 });

export const MembershipModel = mongoose.model<MembershipAttrs>('Membership', membershipSchema);
