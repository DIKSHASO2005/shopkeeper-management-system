import { NextFunction, Request, Response } from 'express';
import * as reportsService from '../services/reportsService.js';
import { Errors } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export async function getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const range = typeof req.query.range === 'string' ? req.query.range : '7d';
    const data = await reportsService.getDashboardSummary(req.tenant!.shopId, range);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getSalesReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const days = typeof req.query.days === 'string' ? req.query.days : '30';
    const data = await reportsService.getSalesReport(req.tenant!.shopId, days);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getPaymentsReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const days = typeof req.query.days === 'string' ? req.query.days : '30';
    const data = await reportsService.getPaymentsReport(req.tenant!.shopId, days);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getInventoryReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await reportsService.getInventoryReport(req.tenant!.shopId);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function getMarginReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const days = typeof req.query.days === 'string' ? req.query.days : '30';
    const data = await reportsService.getMarginReport(req.tenant!.shopId, days);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function exportReportCsv(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const type = typeof req.query.type === 'string' ? req.query.type : 'sales';
    const days = typeof req.query.days === 'string' ? req.query.days : '30';
    const shopId = req.tenant!.shopId;
    let csv = '';
    let filename = `${type}-report.csv`;

    if (type === 'sales') {
      const report = await reportsService.getSalesReport(shopId, days);
      csv = reportsService.toCsvString(
        ['Invoice No', 'Date', 'Customer', 'Method', 'Subtotal', 'Discount', 'GST', 'Total', 'Paid', 'Credit'],
        report.invoices.map((i) => {
          const inv = i as Record<string, unknown>;
          return [
            String(inv.invoiceNo),
            String(inv.createdAt),
            String(inv.customerNameSnapshot),
            String(inv.paymentMethod),
            Number(inv.subtotal),
            Number(inv.discountAmount),
            Number(inv.taxTotal),
            Number(inv.grandTotal),
            Number(inv.paidAmount),
            Number(inv.creditAmount),
          ];
        })
      );
      filename = `sales-report-${days}d.csv`;
    } else if (type === 'payments') {
      const report = await reportsService.getPaymentsReport(shopId, days);
      csv = reportsService.toCsvString(
        ['Reference', 'Date', 'Kind', 'Method', 'Customer', 'Amount', 'Recorded By'],
        report.payments.map((p) => {
          const pay = p as Record<string, unknown>;
          return [
            String(pay.reference),
            String(pay.occurredAt),
            String(pay.kind),
            String(pay.method),
            String(pay.customerName),
            Number(pay.amount),
            String(pay.actorName),
          ];
        })
      );
      filename = `payment-history-${days}d.csv`;
    } else if (type === 'inventory') {
      const report = await reportsService.getInventoryReport(shopId);
      csv = reportsService.toCsvString(
        ['SKU', 'Name', 'Unit', 'Stock Qty', 'Threshold', 'Selling Price', 'Status'],
        report.products.map((p) => {
          const prod = p as Record<string, unknown>;
          const qty = Number(prod.stockQty);
          const thr = Number(prod.lowStockThreshold);
          return [
            String(prod.productCode),
            String(prod.name),
            String(prod.unit),
            qty,
            thr,
            Number(prod.sellingPrice),
            qty === 0 ? 'OUT_OF_STOCK' : qty <= thr ? 'LOW_STOCK' : 'OK',
          ];
        })
      );
    } else if (type === 'margin') {
      const report = await reportsService.getMarginReport(shopId, days);
      csv = reportsService.toCsvString(
        ['Product', 'Qty Sold', 'Revenue', 'Estimated Cost', 'Estimated Margin'],
        report.rows.map((r) => [r.name, r.qty, r.rev, r.cost, Number((r.rev - r.cost).toFixed(2))])
      );
    } else {
      throw Errors.validation('Unsupported report export type.');
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
}
