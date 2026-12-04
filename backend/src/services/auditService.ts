import { ClientSession } from 'mongoose';
import { Role } from '../constants/domain.js';
import { AuditEventAttrs, AuditEventModel } from '../models/AuditEvent.js';
import { makeCorrelationId, makeId } from '../utils/id.js';

export interface RecordAuditInput {
  shopId: string;
  correlationId?: string;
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
}

export async function recordAuditEvent(
  input: RecordAuditInput,
  session?: ClientSession
): Promise<AuditEventAttrs> {
  const doc: AuditEventAttrs = {
    _id: makeId('aud'),
    shopId: input.shopId,
    correlationId: input.correlationId || makeCorrelationId(),
    actorId: input.actorId,
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: input.action,
    entityType: input.entityType,
    entityRef: input.entityRef,
    summary: input.summary,
    beforeValue: input.beforeValue,
    afterValue: input.afterValue,
    reason: input.reason,
    outcome: input.outcome,
    timestamp: new Date(),
  };

  if (session) {
    await AuditEventModel.create([doc], { session });
  } else {
    await AuditEventModel.create(doc);
  }
  return doc;
}
