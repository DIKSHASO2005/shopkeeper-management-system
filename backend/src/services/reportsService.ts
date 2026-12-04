import { CreditLedgerEntryModel } from '../models/CreditLedgerEntry.js';
import { CustomerModel } from '../models/Customer.js';
import { InvoiceModel } from '../models/Invoice.js';
import { PaymentModel } from '../models/Payment.js';
import { ProductModel } from '../models/Product.js';
import { round2 } from '../utils/math.js';

function getCutoffDate(range: string | undefined): Date | null {
  const now = Date.now();
  if (range === 'today' || range === '1') return new Date(now - 24 * 3600 * 1000);
  if (range === '7d' || range === '7') return new Date(now - 7 * 24 * 3600 * 1000);
  if (range === '30d' || range === '30') return new Date(now - 30 * 24 * 3600 * 1000);
  return null;
}

export async function getDashboardSummary(shopId: string, range: string = '7d') {
  const cutoff = getCutoffDate(range);
  const invoiceFilter: Record<string, unknown> = { shopId, status: 'completed' };
  if (cutoff) invoiceFilter.createdAt = { $gte: cutoff };

  const [filteredInvoices, recentBills, alertProducts, ledgerBalances, recentRepayments] =
    await Promise.all([
      InvoiceModel.find(invoiceFilter).exec(),
      InvoiceModel.find({ shopId }).sort({ createdAt: -1 }).limit(6).exec(),
      ProductModel.find({
        shopId,
        active: true,
        $expr: { $lte: ['$stockQty', '$lowStockThreshold'] },
      })
        .sort({ stockQty: 1, name: 1 })
        .exec(),
      CreditLedgerEntryModel.aggregate([
        { $match: { shopId } },
        { $group: { _id: '$customerId', balance: { $sum: '$amount' } } },
      ]).exec(),
      PaymentModel.find({ shopId, kind: 'credit_repayment' })
        .sort({ occurredAt: -1 })
        .limit(4)
        .exec(),
    ]);

  let salesTotal = 0;
  const paymentMix = { cash: 0, upi: 0, card: 0, credit: 0 };
  for (const inv of filteredInvoices) {
    salesTotal = round2(salesTotal + inv.grandTotal);
    paymentMix.credit = round2(paymentMix.credit + inv.creditAmount);
    if (inv.paidAmount > 0) {
      if (inv.paymentMethod === 'upi') paymentMix.upi = round2(paymentMix.upi + inv.paidAmount);
      else if (inv.paymentMethod === 'card') paymentMix.card = round2(paymentMix.card + inv.paidAmount);
      else paymentMix.cash = round2(paymentMix.cash + inv.paidAmount);
    }
  }

  let outstandingUdhaarTotal = 0;
  let customersWithDuesCount = 0;
  for (const entry of ledgerBalances as { _id: string; balance: number }[]) {
    const bal = round2(entry.balance);
    outstandingUdhaarTotal = round2(outstandingUdhaarTotal + bal);
    if (bal > 0) customersWithDuesCount++;
  }

  const outOfStockCount = alertProducts.filter((p) => p.stockQty === 0).length;

  return {
    salesTotal,
    billCount: filteredInvoices.length,
    paymentMix,
    lowStockCount: alertProducts.length,
    outOfStockCount,
    outstandingUdhaarTotal,
    customersWithDuesCount,
    alertProducts: alertProducts.map((p) => p.toJSON()),
    recentBills: recentBills.map((i) => i.toJSON()),
    recentRepayments: recentRepayments.map((p) => p.toJSON()),
  };
}

export async function getSalesReport(shopId: string, days: string = '30') {
  const cutoff = getCutoffDate(days);
  const filter: Record<string, unknown> = { shopId, status: 'completed' };
  if (cutoff) filter.createdAt = { $gte: cutoff };

  const invoices = await InvoiceModel.find(filter).sort({ createdAt: -1 }).exec();
  let gross = 0;
  let discount = 0;
  let tax = 0;
  let netTotal = 0;
  let paid = 0;
  let credit = 0;

  for (const inv of invoices) {
    gross = round2(gross + inv.subtotal);
    discount = round2(discount + inv.discountAmount);
    tax = round2(tax + inv.taxTotal);
    netTotal = round2(netTotal + inv.grandTotal);
    paid = round2(paid + inv.paidAmount);
    credit = round2(credit + inv.creditAmount);
  }

  return {
    summary: { gross, discount, tax, netTotal, paid, credit, billCount: invoices.length },
    invoices: invoices.map((i) => i.toJSON()),
  };
}

export async function getPaymentsReport(shopId: string, days: string = '30') {
  const cutoff = getCutoffDate(days);
  const filter: Record<string, unknown> = { shopId };
  if (cutoff) filter.occurredAt = { $gte: cutoff };

  const [payments, customers] = await Promise.all([
    PaymentModel.find(filter).sort({ occurredAt: -1 }).exec(),
    CustomerModel.find({ shopId }).exec(),
  ]);

  const custMap = new Map(customers.map((c) => [c._id, c.name]));
  const totalsByMethod = { cash: 0, upi: 0, card: 0 };
  let salePaymentsTotal = 0;
  let repaymentsTotal = 0;

  for (const p of payments) {
    totalsByMethod[p.method] = round2(totalsByMethod[p.method] + p.amount);
    if (p.kind === 'sale_payment') salePaymentsTotal = round2(salePaymentsTotal + p.amount);
    else repaymentsTotal = round2(repaymentsTotal + p.amount);
  }

  return {
    summary: {
      totalCollected: round2(salePaymentsTotal + repaymentsTotal),
      salePaymentsTotal,
      repaymentsTotal,
      totalsByMethod,
    },
    payments: payments.map((p) => ({
      ...p.toJSON(),
      customerName: p.customerId ? custMap.get(p.customerId) || 'Customer' : 'Walk-in',
    })),
  };
}

export async function getInventoryReport(shopId: string) {
  const products = await ProductModel.find({ shopId, active: true })
    .sort({ stockQty: 1, name: 1 })
    .exec();

  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalUnits = 0;
  let estimatedRetailValue = 0;

  for (const p of products) {
    totalUnits += p.stockQty;
    estimatedRetailValue = round2(estimatedRetailValue + p.stockQty * p.sellingPrice);
    if (p.stockQty === 0) outOfStockCount++;
    if (p.stockQty <= p.lowStockThreshold) lowStockCount++;
  }

  return {
    summary: {
      activeSkuCount: products.length,
      totalUnits,
      lowStockCount,
      outOfStockCount,
      estimatedRetailValue,
    },
    products: products.map((p) => p.toJSON()),
  };
}

export async function getMarginReport(shopId: string, days: string = '30') {
  const cutoff = getCutoffDate(days);
  const filter: Record<string, unknown> = { shopId, status: 'completed' };
  if (cutoff) filter.createdAt = { $gte: cutoff };

  const [invoices, products] = await Promise.all([
    InvoiceModel.find(filter).exec(),
    ProductModel.find({ shopId }).exec(),
  ]);

  const prodMap = new Map(products.map((p) => [p._id, p]));
  let revenueWithCost = 0;
  let totalCost = 0;
  let excludedLines = 0;
  const byProduct = new Map<
    string,
    { productId: string; name: string; qty: number; rev: number; cost: number }
  >();

  for (const inv of invoices) {
    for (const line of inv.lines) {
      const prod = prodMap.get(line.productId);
      if (!prod || prod.costPrice === undefined || prod.costPrice === null) {
        excludedLines++;
        continue;
      }
      const lineCost = round2(prod.costPrice * line.qty);
      revenueWithCost = round2(revenueWithCost + line.lineTotal);
      totalCost = round2(totalCost + lineCost);

      const curr = byProduct.get(prod._id) || {
        productId: prod._id,
        name: line.productNameSnapshot,
        qty: 0,
        rev: 0,
        cost: 0,
      };
      curr.qty += line.qty;
      curr.rev = round2(curr.rev + line.lineTotal);
      curr.cost = round2(curr.cost + lineCost);
      byProduct.set(prod._id, curr);
    }
  }

  const grossMargin = round2(revenueWithCost - totalCost);
  const marginPct = revenueWithCost > 0 ? round2((grossMargin / revenueWithCost) * 100) : 0;

  return {
    disclaimer: 'Estimated gross margin only; items without reliable cost data are excluded. Not statutory accounting.',
    revenueWithCost,
    totalCost,
    grossMargin,
    marginPct,
    excludedLines,
    rows: Array.from(byProduct.values()).sort((a, b) => b.rev - a.rev),
  };
}

export function toCsvString(headers: string[], rows: (string | number)[][]): string {
  const escape = (cell: string | number): string => {
    let str = String(cell ?? '');
    // Neutralize spreadsheet formula injection on string cells
    if (typeof cell === 'string' && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');
}
