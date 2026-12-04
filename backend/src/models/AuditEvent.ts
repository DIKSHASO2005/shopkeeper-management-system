import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { Role } from '../constants/domain.js';
import { baseSchemaOptions } from './schemaOptions.js';

export interface AuditEventAttrs {
  _id: string;
  shopId: string;
  correlationId: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityRef: string;
  summary: string;
  beforeValue?: string;
  afterValue?: string;
  reason?: string;
  outcome: 'success' | 'denied' | 'failed';
  timestamp: Date;
}

export type AuditEventDocument = HydratedDocument<AuditEventAttrs>;

const auditEventSchema = new Schema<AuditEventAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    correlationId: { type: String, required: true },
    actorId: { type: String, required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, enum: ['owner', 'manager', 'cashier', 'inventory'], required: true },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityRef: { type: String, required: true },
    summary: { type: String, required: true },
    beforeValue: { type: String },
    afterValue: { type: String },
    reason: { type: String },
    outcome: { type: String, enum: ['success', 'denied', 'failed'], required: true },
    timestamp: { type: Date, default: () => new Date(), required: true },
  },
  { ...baseSchemaOptions() }
);

auditEventSchema.index({ shopId: 1, timestamp: -1 });
auditEventSchema.index({ shopId: 1, action: 1, timestamp: -1 });

export const AuditEventModel = mongoose.model<AuditEventAttrs>('AuditEvent', auditEventSchema);
