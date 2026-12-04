import { NextFunction, Request, Response } from 'express';
import * as inventoryService from '../services/inventoryService.js';
import { sendSuccess } from '../utils/response.js';

export async function listAlerts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await inventoryService.listLowStockAlerts(req.tenant!.shopId);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function listMovements(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await inventoryService.listStockMovements(
      req.tenant!.shopId,
      req.query as Record<string, unknown>
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function adjustStock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await inventoryService.adjustStock(
      req.tenant!,
      req.auth!,
      req.body,
      req.correlationId
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}
