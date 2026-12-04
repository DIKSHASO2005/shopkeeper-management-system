import { NextFunction, Request, Response } from 'express';
import { PrintFormat } from '../constants/domain.js';
import { generateInvoicePdfBuffer } from '../integrations/pdfGenerator.js';
import * as billingService from '../services/billingService.js';
import { sendSuccess } from '../utils/response.js';

export async function listInvoices(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await billingService.listInvoices(
      req.tenant!.shopId,
      req.query as Record<string, unknown>
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const inv = await billingService.getInvoiceById(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.correlationId
    );
    sendSuccess(res, (inv as unknown as { toJSON: () => unknown }).toJSON(), 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getInvoiceByIdempotency(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await billingService.getInvoiceByIdempotencyKey(
      req.tenant!.shopId,
      req.params.key
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function createInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await billingService.commitBill(
      req.tenant!,
      req.auth!,
      req.body,
      req.correlationId
    );
    sendSuccess(res, result.invoice, result.replayed ? 200 : 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function voidInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await billingService.voidInvoice(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.body.reason,
      req.correlationId
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function markWhatsAppShare(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await billingService.markWhatsAppShare(
      req.tenant!.shopId,
      req.params.id,
      req.body.status
    );
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function downloadInvoicePdf(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const inv = await billingService.getInvoiceById(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.correlationId
    );
    const requestedFormat = req.query.format === 'thermal80' || req.query.format === 'a4'
      ? (req.query.format as PrintFormat)
      : req.tenant!.shop.settings.printFormat;

    const buffer = await generateInvoicePdfBuffer(inv, req.tenant!.shop, requestedFormat);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${inv.invoiceNo}.pdf"`);
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}
