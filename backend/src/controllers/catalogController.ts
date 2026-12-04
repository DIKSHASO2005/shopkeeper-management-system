import { NextFunction, Request, Response } from 'express';
import * as catalogService from '../services/catalogService.js';
import { sendSuccess } from '../utils/response.js';

export async function listCategories(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await catalogService.listCategories(req.tenant!.shopId);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await catalogService.saveCategory(req.tenant!, req.body);
    sendSuccess(res, data, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await catalogService.saveCategory(req.tenant!, req.body, req.params.id);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function listProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await catalogService.listProducts(req.tenant!.shopId, req.query as Record<string, unknown>);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getProductByBarcode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await catalogService.findProductByBarcode(req.tenant!.shopId, req.params.code);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await catalogService.getProductById(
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

export async function createProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await catalogService.createProduct(
      req.tenant!,
      req.auth!,
      req.body,
      req.correlationId
    );
    sendSuccess(res, data, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await catalogService.updateProduct(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.body,
      req.correlationId
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function toggleProductActive(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await catalogService.toggleProductActive(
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
