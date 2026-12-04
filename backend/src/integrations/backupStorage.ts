import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getEnv } from '../config/env.js';

function sanitizeSegment(seg: string): string {
  if (!/^[a-zA-Z0-9_-]+$/.test(seg)) {
    throw new Error('Invalid backup identifier.');
  }
  return seg;
}

function getBackupFilePath(shopId: string, backupId: string): string {
  const baseDir = path.resolve(getEnv().BACKUP_DIR);
  const safeShop = sanitizeSegment(shopId);
  const safeId = sanitizeSegment(backupId);
  const target = path.resolve(baseDir, safeShop, `${safeId}.json`);
  if (!target.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid backup path.');
  }
  return target;
}

export async function writeBackupSnapshot(
  shopId: string,
  backupId: string,
  snapshot: Record<string, unknown>
): Promise<{ storageRef: string; checksumSha256: string }> {
  const filePath = getBackupFilePath(shopId, backupId);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const payload = JSON.stringify(snapshot, null, 2);
  const checksumSha256 = crypto.createHash('sha256').update(payload).digest('hex');
  await fs.writeFile(filePath, payload, 'utf8');
  return {
    storageRef: `local://${shopId}/${backupId}.json`,
    checksumSha256,
  };
}

export async function readAndVerifyBackupSnapshot(
  shopId: string,
  backupId: string,
  expectedChecksum?: string
): Promise<{ raw: string; parsed: Record<string, unknown> }> {
  const filePath = getBackupFilePath(shopId, backupId);
  const raw = await fs.readFile(filePath, 'utf8');
  const actualChecksum = crypto.createHash('sha256').update(raw).digest('hex');
  if (expectedChecksum && actualChecksum !== expectedChecksum) {
    throw new Error('Backup checksum verification failed.');
  }
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  if (parsed.shopId !== shopId) {
    throw new Error('Backup tenant mismatch.');
  }
  return { raw, parsed };
}
