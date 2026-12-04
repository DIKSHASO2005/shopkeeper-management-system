import { NextFunction, Request, Response } from 'express';
import * as spService from '../services/supplierPurchaseService.js';
import { sendSuccess } from '../utils/response.js';

export async function listSuppliers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await spService.listSuppliers(req.tenant!.shopId);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function createSupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await spService.createSupplier(req.tenant!.shopId, req.body);
    sendSuccess(res, data, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function updateSupplier(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await spService.updateSupplier(req.tenant!.shopId, req.params.id, req.body);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function toggleSupplierActive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await spService.toggleSupplierActive(req.tenant!.shopId, req.params.id);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function listPurchases(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await spService.listPurchases(
      req.tenant!.shopId,
      req.query as Record<string, unknown>
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function createPurchase(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await spService.createPurchase(req.tenant!, req.auth!, req.body);
    sendSuccess(res, data, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function receivePurchase(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await spService.receivePurchase(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.body.receivedLines,
      req.correlationId
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function cancelPurchase(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await spService.cancelPurchase(req.tenant!.shopId, req.params.id);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}
