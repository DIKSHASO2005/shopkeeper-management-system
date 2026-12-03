import React, { useMemo, useState } from 'react';
import { Download, Info } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { downloadCsv, formatDateTime, formatINR, round2 } from '../utils/format';

type ReportTab = 'sales' | 'payments' | 'inventory' | 'margin';

export const ReportsView: React.FC = () => {
  const { invoices, payments, products, customers, activeShop, can } = useStore();
  const [tab, setTab] = useState<ReportTab>('sales');
  const [daysFilter, setDaysFilter] = useState<'1' | '7' | '30' | 'all'>('30');

  const tz = activeShop?.settings.timezone || 'Asia/Kolkata';

  const cutoffMs = useMemo(() => {
    if (daysFilter === 'all') return 0;
    return Date.now() - Number(daysFilter) * 24 * 3600 * 1000;
  }, [daysFilter]);

  const completedInvoices = useMemo(
    () =>
      invoices.filter(
        (i) => i.status === 'completed' && new Date(i.createdAt).getTime() >= cutoffMs
      ),
    [invoices, cutoffMs]
  );

  const filteredPayments = useMemo(
    () => payments.filter((p) => new Date(p.occurredAt).getTime() >= cutoffMs),
    [payments, cutoffMs]
  );

  const salesSummary = useMemo(() => {
    let gross = 0;
    let discount = 0;
    let tax = 0;
    let paid = 0;
    let credit = 0;
    for (const inv of completedInvoices) {
      gross = round2(gross + inv.subtotal);
      discount = round2(discount + inv.discountAmount);
      tax = round2(tax + inv.taxTotal);
      paid = round2(paid + inv.paidAmount);
      credit = round2(credit + inv.creditAmount);
    }
    const netTotal = round2(completedInvoices.reduce((s, i) => s + i.grandTotal, 0));
    return { gross, discount, tax, netTotal, paid, credit };
  }, [completedInvoices]);

  // FR-REP-03: Estimated gross margin excluding items without reliable cost data
  const marginData = useMemo(() => {
    let revenueWithCost = 0;
    let totalCost = 0;
    let excludedLines = 0;
    const byProduct = new Map<string, { name: string; qty: number; rev: number; cost: number }>();

    for (const inv of completedInvoices) {
      for (const line of inv.lines) {
        const prod = products.find((p) => p.id === line.productId);
        if (!prod || prod.costPrice === undefined) {
          excludedLines++;
          continue;
        }
        const costForLine = round2(prod.costPrice * line.qty);
        revenueWithCost = round2(revenueWithCost + line.lineTotal);
        totalCost = round2(totalCost + costForLine);
        const curr = byProduct.get(prod.id) || {
          name: line.productNameSnapshot,
          qty: 0,
          rev: 0,
          cost: 0,
        };
        curr.qty += line.qty;
        curr.rev = round2(curr.rev + line.lineTotal);
        curr.cost = round2(curr.cost + costForLine);
        byProduct.set(prod.id, curr);
      }
    }
    const grossMargin = round2(revenueWithCost - totalCost);
    const marginPct = revenueWithCost > 0 ? round2((grossMargin / revenueWithCost) * 100) : 0;
    return {
      revenueWithCost,
      totalCost,
      grossMargin,
      marginPct,
      excludedLines,
      rows: Array.from(byProduct.values()).sort((a, b) => b.rev - a.rev),
    };
  }, [completedInvoices, products]);

  const handleExportCsv = () => {
    if (!can('reports:export')) return;
    if (tab === 'sales') {
      downloadCsv(
        `sales-report-${daysFilter}d.csv`,
        ['Invoice No', 'Date', 'Customer', 'Method', 'Subtotal', 'Discount', 'GST', 'Total', 'Paid', 'Credit'],
        completedInvoices.map((i) => [
          i.invoiceNo,
          formatDateTime(i.createdAt, tz),
          i.customerNameSnapshot,
          i.paymentMethod,
          i.subtotal,
          i.discountAmount,
          i.taxTotal,
          i.grandTotal,
          i.paidAmount,
          i.creditAmount,
        ])
      );
    } else if (tab === 'payments') {
      downloadCsv(
        `payment-history-${daysFilter}d.csv`,
        ['Reference', 'Date', 'Kind', 'Method', 'Customer', 'Amount', 'Recorded By'],
        filteredPayments.map((p) => [
          p.reference,
          formatDateTime(p.occurredAt, tz),
          p.kind,
          p.method,
          customers.find((c) => c.id === p.customerId)?.name || 'Walk-in',
          p.amount,
          p.actorName,
        ])
      );
    } else if (tab === 'inventory') {
      downloadCsv(
        'inventory-stock-report.csv',
        ['SKU', 'Product Name', 'Unit', 'Selling Price', 'On Hand', 'Min Threshold', 'Status'],
        products
          .filter((p) => p.active)
          .map((p) => [
            p.productCode,
            p.name,
            p.unit,
            p.sellingPrice,
            p.stockQty,
            p.lowStockThreshold,
            p.stockQty === 0 ? 'Out of Stock' : p.stockQty <= p.lowStockThreshold ? 'Low Stock' : 'Nominal',
          ])
      );
    } else {
      downloadCsv(
        `estimated-margin-${daysFilter}d.csv`,
        ['Product', 'Sold Qty', 'Revenue', 'Recorded Cost', 'Est Gross Margin'],
        marginData.rows.map((r) => [r.name, r.qty, r.rev, r.cost, round2(r.rev - r.cost)])
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Shop Performance Reports
          </h2>
          <p className="text-sm text-slate-500">
            Reconciled to persisted invoices, payment records, and current stock balances ({tz}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab !== 'inventory' && (
            <select
              value={daysFilter}
              onChange={(e) => setDaysFilter(e.target.value as '1' | '7' | '30' | 'all')}
              aria-label="Report date window"
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
            >
              <option value="1">Last 24 Hours</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="all">All Time</option>
            </select>
          )}
          {can('reports:export') && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Report Tabs */}
      <div className="inline-flex flex-wrap items-center p-1 bg-slate-200/70 rounded-lg">
        {(
          [
            { id: 'sales', label: 'Sales Summary' },
            { id: 'payments', label: 'Payment History' },
            { id: 'inventory', label: 'Inventory & Low Stock' },
            { id: 'margin', label: 'Profit Indicators (Est.)' },
          ] as { id: ReportTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'sales' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Completed Sales</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatINR(salesSummary.netTotal)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">GST Tax Snapshot</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatINR(salesSummary.tax)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Discounts Granted</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatINR(salesSummary.discount)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Credit Issued</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-700">
                {formatINR(salesSummary.credit)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 text-right">GST</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Collected</th>
                  <th className="py-3 px-4 text-right">Udhaar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {completedInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      {inv.invoiceNo}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                      {formatDateTime(inv.createdAt, tz)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{inv.customerNameSnapshot}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatINR(inv.taxTotal)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(inv.grandTotal)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {formatINR(inv.paidAmount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                      {formatINR(inv.creditAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Recorded By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredPayments.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{p.reference}</td>
                  <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                    {formatDateTime(p.occurredAt, tz)}
                  </td>
                  <td className="py-2.5 px-4">
                    {p.kind === 'credit_repayment' ? 'Udhaar Repayment' : 'Counter Sale Payment'}
                  </td>
                  <td className="py-2.5 px-4 uppercase font-medium">{p.method}</td>
                  <td className="py-2.5 px-4 text-slate-700">
                    {customers.find((c) => c.id === p.customerId)?.name || 'Walk-in'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {formatINR(p.amount)}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{p.actorName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'inventory' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4 text-right">On Hand</th>
                <th className="py-3 px-4 text-right">Threshold</th>
                <th className="py-3 px-4">Condition</th>
                <th className="py-3 px-4 text-right">Retail Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {products
                .filter((p) => p.active)
                .map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-600">{p.productCode}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{p.name}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {p.stockQty}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                      {p.lowStockThreshold}
                    </td>
                    <td className="py-2.5 px-4">
                      {p.stockQty === 0 ? (
                        <span className="text-red-700 font-semibold">Out of Stock</span>
                      ) : p.stockQty <= p.lowStockThreshold ? (
                        <span className="text-amber-700 font-semibold">Low Stock</span>
                      ) : (
                        <span className="text-emerald-700">In Stock</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatINR(p.stockQty * p.sellingPrice)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'margin' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <div>
              <strong>Estimated Gross Margin Indicator Only (FR-REP-03):</strong> Calculated from recorded product purchase costs. Items without reliable cost data ({marginData.excludedLines} lines) are excluded. This is not statutory accounting or tax filing.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Revenue (Costed Items)</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatINR(marginData.revenueWithCost)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Recorded Cost of Goods</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatINR(marginData.totalCost)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Est. Gross Margin</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700">
                {formatINR(marginData.grossMargin)} ({marginData.marginPct}%)
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4 text-right">Units Sold</th>
                  <th className="py-3 px-4 text-right">Sales Value</th>
                  <th className="py-3 px-4 text-right">Recorded Cost</th>
                  <th className="py-3 px-4 text-right">Est. Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {marginData.rows.map((r, i) => (
                  <tr key={i}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{r.name}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{r.qty}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatINR(r.rev)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatINR(r.cost)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatINR(round2(r.rev - r.cost))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
