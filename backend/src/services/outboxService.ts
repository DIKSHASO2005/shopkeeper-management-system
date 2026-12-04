import { ClientSession } from 'mongoose';
import { logger } from '../config/logger.js';
import { OutboxEventAttrs, OutboxEventModel, OutboxEventType } from '../models/OutboxEvent.js';
import { ProductModel } from '../models/Product.js';
import { makeCorrelationId, makeId } from '../utils/id.js';

export interface EnqueueOutboxInput {
  shopId: string;
  correlationId?: string;
  eventType: OutboxEventType;
  entityType: string;
  entityId: string;
  dedupeKey?: string;
  payload?: Record<string, unknown>;
}

export async function enqueueOutboxEvent(
  input: EnqueueOutboxInput,
  session?: ClientSession
): Promise<OutboxEventAttrs | null> {
  if (input.dedupeKey) {
    const existing = await OutboxEventModel.findOne({
      shopId: input.shopId,
      dedupeKey: input.dedupeKey,
      status: { $in: ['pending', 'processing', 'completed'] },
    })
      .session(session || null)
      .exec();
    if (existing) {
      return null;
    }
  }

  const doc: OutboxEventAttrs = {
    _id: makeId('out'),
    shopId: input.shopId,
    correlationId: input.correlationId || makeCorrelationId(),
    eventType: input.eventType,
    entityType: input.entityType,
    entityId: input.entityId,
    dedupeKey: input.dedupeKey,
    payload: input.payload || {},
    status: 'pending',
    attempts: 0,
    maxAttempts: 5,
    nextRetryAt: new Date(),
    createdAt: new Date(),
  };

  if (session) {
    await OutboxEventModel.create([doc], { session });
  } else {
    await OutboxEventModel.create(doc);
  }
  return doc;
}

async function handleOutboxEvent(ev: OutboxEventAttrs): Promise<void> {
  switch (ev.eventType) {
    case 'InvoiceCompleted': {
      const productIds = Array.isArray(ev.payload?.productIds)
        ? (ev.payload.productIds as string[])
        : [];
      if (productIds.length > 0) {
        const lowProducts = await ProductModel.find({
          shopId: ev.shopId,
          _id: { $in: productIds },
          active: true,
          $expr: { $lte: ['$stockQty', '$lowStockThreshold'] },
        }).exec();
        for (const prod of lowProducts) {
          await enqueueOutboxEvent({
            shopId: ev.shopId,
            correlationId: ev.correlationId,
            eventType: 'StockThresholdReached',
            entityType: 'Product',
            entityId: prod._id,
            dedupeKey: `low_stock:${prod._id}:${prod.stockQty}`,
            payload: {
              productCode: prod.productCode,
              name: prod.name,
              stockQty: prod.stockQty,
              lowStockThreshold: prod.lowStockThreshold,
            },
          });
        }
      }
      logger.info('outbox_invoice_completed_processed', {
        shopId: ev.shopId,
        invoiceId: ev.entityId,
        correlationId: ev.correlationId,
      });
      break;
    }
    case 'StockThresholdReached':
    case 'PurchaseReceived':
    case 'SubscriptionStatusChanged':
    case 'BackupFailed': {
      logger.info('outbox_event_processed', {
        eventType: ev.eventType,
        shopId: ev.shopId,
        entityId: ev.entityId,
        correlationId: ev.correlationId,
      });
      break;
    }
  }
}

export async function processPendingOutboxEvents(batchSize = 20): Promise<number> {
  let processed = 0;
  for (let i = 0; i < batchSize; i++) {
    const now = new Date();
    const job = await OutboxEventModel.findOneAndUpdate(
      { status: 'pending', nextRetryAt: { $lte: now } },
      { $set: { status: 'processing' }, $inc: { attempts: 1 } },
      { sort: { createdAt: 1 }, new: true }
    ).exec();

    if (!job) break;

    try {
      await handleOutboxEvent(job.toObject());
      await OutboxEventModel.updateOne(
        { _id: job._id },
        { $set: { status: 'completed', processedAt: new Date() } }
      ).exec();
      processed++;
    } catch (err) {
      const nextAttempts = job.attempts;
      const isDead = nextAttempts >= job.maxAttempts;
      const backoffMs = Math.min(60_000, Math.pow(2, nextAttempts) * 1000);
      await OutboxEventModel.updateOne(
        { _id: job._id },
        {
          $set: {
            status: isDead ? 'dead_letter' : 'pending',
            nextRetryAt: new Date(Date.now() + backoffMs),
            lastError: err instanceof Error ? err.message : String(err),
          },
        }
      ).exec();
      logger.warn('outbox_event_retry_scheduled', {
        outboxId: job._id,
        shopId: job.shopId,
        attempts: nextAttempts,
        deadLetter: isDead,
      });
    }
  }
  return processed;
}
