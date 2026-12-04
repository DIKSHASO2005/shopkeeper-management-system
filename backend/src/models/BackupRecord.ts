import mongoose, { HydratedDocument, Schema } from 'mongoose';
import { baseSchemaOptions } from './schemaOptions.js';

export interface BackupRecordAttrs {
  _id: string;
  shopId: string;
  timestamp: Date;
  status: 'completed' | 'failed';
  storageRef: string;
  checksumSha256?: string;
  recordCount: number;
  triggeredBy: string;
  note?: string;
  verifiedAt?: Date;
}

export type BackupRecordDocument = HydratedDocument<BackupRecordAttrs>;

const backupRecordSchema = new Schema<BackupRecordAttrs>(
  {
    _id: { type: String, required: true },
    shopId: { type: String, required: true },
    timestamp: { type: Date, default: () => new Date(), required: true },
    status: { type: String, enum: ['completed', 'failed'], required: true },
    storageRef: { type: String, required: true },
    checksumSha256: { type: String },
    recordCount: { type: Number, required: true, min: 0 },
    triggeredBy: { type: String, required: true },
    note: { type: String },
    verifiedAt: { type: Date },
  },
  { ...baseSchemaOptions() }
);

backupRecordSchema.index({ shopId: 1, timestamp: -1 });

export const BackupRecordModel = mongoose.model<BackupRecordAttrs>(
  'BackupRecord',
  backupRecordSchema
);
