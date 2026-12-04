import { NextFunction, Request, Response } from 'express';
import * as customerService from '../services/customerService.js';
import { sendSuccess } from '../utils/response.js';

export async function listCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await customerService.listCustomers(
      req.tenant!.shopId,
      req.query as Record<string, unknown>
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function createCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await customerService.createCustomer(req.tenant!, req.body);
    sendSuccess(res, data, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function updateCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await customerService.updateCustomer(req.tenant!, req.params.id, req.body);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function toggleCustomerActive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await customerService.toggleCustomerActive(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.correlationId
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getCustomerLedger(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await customerService.getCustomerLedger(req.tenant!.shopId, req.params.id);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function recordRepayment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await customerService.recordRepayment(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.body,
      req.correlationId
    );
    sendSuccess(res, data, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}
