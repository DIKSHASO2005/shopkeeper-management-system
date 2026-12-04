import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export interface SessionAttrs {
  _id: string;
  userId: string;
  shopId: string;
  refreshTokenHash: string;
  locked: boolean;
  expiresAt: Date;
  revokedAt?: Date | null;
  userAgent?: string;
  ipAddress?: string;
}

export type SessionDocument = HydratedDocument<SessionAttrs>;

const sessionSchema = new Schema<SessionAttrs>(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true, ref: 'User' },
    shopId: { type: String, required: true, ref: 'Shop' },
    refreshTokenHash: { type: String, required: true },
    locked: { type: Boolean, default: false, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    userAgent: { type: String },
    ipAddress: { type: String },
  },
  { ...baseSchemaOptions(), timestamps: true }
);

sessionSchema.index({ userId: 1, shopId: 1, revokedAt: 1 });
sessionSchema.index({ refreshTokenHash: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });

export const SessionModel = mongoose.model<SessionAttrs>('Session', sessionSchema);
