import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { Role } from '../constants/domain.js';
import { baseSchemaOptions } from './schemaOptions.js';

export interface StaffInvitationAttrs {
  _id: string;
  shopId: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  token: string;
  expiresAt: Date;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
  invitedByUserId: string;
}

export type StaffInvitationDocument = HydratedDocument<StaffInvitationAttrs>;

const staffInvitationSchema = new Schema<StaffInvitationAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true },
    role: { type: String, enum: ['owner', 'manager', 'cashier', 'inventory'], required: true },
    token: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    status: { type: String, enum: ['pending', 'accepted', 'expired', 'revoked'], default: 'pending', required: true },
    invitedByUserId: { type: String, required: true },
  },
  { ...baseSchemaOptions(), timestamps: true }
);

staffInvitationSchema.index({ shopId: 1, email: 1, status: 1 });
staffInvitationSchema.index({ token: 1 }, { unique: true });

export const StaffInvitationModel = mongoose.model<StaffInvitationAttrs>(
  'StaffInvitation',
  staffInvitationSchema
);
