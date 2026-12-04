import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export type OutboxEventType =
  | 'InvoiceCompleted'
  | 'StockThresholdReached'
  | 'PurchaseReceived'
  | 'SubscriptionStatusChanged'
  | 'BackupFailed';

export interface OutboxEventAttrs {
  _id: string;
  shopId: string;
  correlationId: string;
  eventType: OutboxEventType;
  entityType: string;
  entityId: string;
  dedupeKey?: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'processing' | 'completed' | 'dead_letter';
  attempts: number;
  maxAttempts: number;
  nextRetryAt: Date;
  lastError?: string;
  processedAt?: Date;
  createdAt: Date;
}

export type OutboxEventDocument = HydratedDocument<OutboxEventAttrs>;

const outboxEventSchema = new Schema<OutboxEventAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    correlationId: { type: String, required: true },
    eventType: {
      type: String,
      enum: [
        'InvoiceCompleted',
        'StockThresholdReached',
        'PurchaseReceived',
        'SubscriptionStatusChanged',
        'BackupFailed',
      ],
      required: true,
    },
    entityType: { type: String, required: true },
    entityId: { type: String, required: true },
    dedupeKey: { type: String },
    payload: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'dead_letter'],
      default: 'pending',
      required: true,
    },
    attempts: { type: Number, default: 0, required: true },
    maxAttempts: { type: Number, default: 5, required: true },
    nextRetryAt: { type: Date, default: () => new Date(), required: true },
    lastError: { type: String },
    processedAt: { type: Date },
    createdAt: { type: Date, default: () => new Date(), required: true },
  },
  { ...baseSchemaOptions() }
);

outboxEventSchema.index({ status: 1, nextRetryAt: 1 });
outboxEventSchema.index({ shopId: 1, createdAt: -1 });
outboxEventSchema.index({ shopId: 1, dedupeKey: 1 }, { sparse: true });

export const OutboxEventModel = mongoose.model<OutboxEventAttrs>('OutboxEvent', outboxEventSchema);
