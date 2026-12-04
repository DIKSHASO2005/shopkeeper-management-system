import { NextFunction, Request, Response } from 'express';
import * as shopService from '../services/shopService.js';
import { sendSuccess } from '../utils/response.js';

export async function getSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendSuccess(res, req.tenant!.shop.toJSON(), 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const shop = await shopService.updateShopSettings(
      req.tenant!,
      req.auth!,
      req.body,
      req.correlationId
    );
    sendSuccess(res, shop, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getSubscription(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sub = await shopService.getSubscription(req.tenant!.shopId);
    sendSuccess(res, sub, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function updateSubscription(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sub = await shopService.updateSubscription(
      req.tenant!,
      req.auth!,
      req.body.planCode,
      req.body.status,
      req.correlationId
    );
    sendSuccess(res, sub, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function listBackups(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const items = await shopService.listBackups(req.tenant!.shopId);
    sendSuccess(res, items, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function createBackup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const bkp = await shopService.triggerManualBackup(req.tenant!, req.auth!, req.correlationId);
    sendSuccess(res, bkp, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function verifyRestore(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const bkp = await shopService.verifyBackupRestore(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.correlationId
    );
    sendSuccess(res, bkp, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function downloadBackup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const raw = await shopService.getBackupSnapshotRaw(req.tenant!.shopId, req.params.id);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.id}.json"`);
    res.status(200).send(raw);
  } catch (err) {
    next(err);
  }
}
