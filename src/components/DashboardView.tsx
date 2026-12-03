import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  IndianRupee,
  PackageX,
  Receipt,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { NavSection } from '../types/domain';
import { formatDateTime, formatINR, round2 } from '../utils/format';

interface DashboardViewProps {
  onNavigate: (nav: NavSection) => void;
  onOpenInvoice: (invoiceId: string) => void;
  onSelectProductForStock?: (productId: string) => void;
}

type DateRangeKey = 'today' | '7d' | '30d' | 'all';

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onOpenInvoice,
  onSelectProductForStock,
}) => {
  const {
    invoices,
    products,
    customers,
    creditLedgerEntries,
    payments,
    activeShop,
    can,
  } = useStore();

  const [dateRange, setDateRange] = useState<DateRangeKey>('7d');

  const filteredInvoices = useMemo(() => {
    const now = Date.now();
    const cutoffMs: Record<DateRangeKey, number> = {
      today: 24 * 3600 * 1000,
      '7d': 7 * 24 * 3600 * 1000,
      '30d': 30 * 24 * 3600 * 1000,
      all: Infinity,
    };
    const cutoff = cutoffMs[dateRange];
    return invoices.filter((inv) => {
      if (inv.status !== 'completed') return false;
      if (cutoff === Infinity) return true;
      return now - new Date(inv.createdAt).getTime() <= cutoff;
    });
  }, [invoices, dateRange]);

  const salesTotal = useMemo(
    () => round2(filteredInvoices.reduce((sum, i) => sum + i.grandTotal, 0)),
    [filteredInvoices]
  );

  const billCount = filteredInvoices.length;

  const alertProducts = useMemo(
    () =>
      products
        .filter((p) => p.active && p.stockQty <= p.lowStockThreshold)
        .sort((a, b) => a.stockQty - b.stockQty),
    [products]
  );

  const outOfStockCount = useMemo(
    () => alertProducts.filter((p) => p.stockQty === 0).length,
    [alertProducts]
  );

  const outstandingUdhaarTotal = useMemo(
    () => round2(creditLedgerEntries.reduce((sum, e) => sum + e.amount, 0)),
    [creditLedgerEntries]
  );

  const customersWithDuesCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of creditLedgerEntries) {
      map.set(e.customerId, round2((map.get(e.customerId) || 0) + e.amount));
    }
    let count = 0;
    for (const val of map.values()) {
      if (val > 0) count++;
    }
    return count;
  }, [creditLedgerEntries]);

  const paymentMix = useMemo(() => {
    const mix = { cash: 0, upi: 0, card: 0, credit: 0 };
    for (const inv of filteredInvoices) {
      mix.credit = round2(mix.credit + inv.creditAmount);
      if (inv.paidAmount > 0) {
        if (inv.paymentMethod === 'upi') mix.upi = round2(mix.upi + inv.paidAmount);
        else if (inv.paymentMethod === 'card') mix.card = round2(mix.card + inv.paidAmount);
        else mix.cash = round2(mix.cash + inv.paidAmount);
      }
    }
    return mix;
  }, [filteredInvoices]);

  const recentBills = invoices.slice(0, 6);
  const recentRepayments = payments.filter((p) => p.kind === 'credit_repayment').slice(0, 4);
  const tz = activeShop?.settings.timezone || 'Asia/Kolkata';

  return (
    <div className="space-y-6">
      {/* Header + Date Range Segmented Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Daily Store Operations
          </h2>
          <p className="text-sm text-slate-500">
            Reconciled from persisted invoices, stock movements, and customer udhaar ledger.
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'today', label: '24 Hours' },
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
              { id: 'all', label: 'All Time' },
            ] as { id: DateRangeKey; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDateRange(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                dateRange === opt.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Grid (FR-DASH-01) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Sales Total</span>
            <IndianRupee className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatINR(salesTotal)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Completed bills in selected window
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Completed Bills</span>
            <Receipt className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {billCount}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Avg bill:{' '}
            <span className="font-mono tabular-nums text-slate-700">
              {billCount > 0 ? formatINR(salesTotal / billCount) : formatINR(0)}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Low & Out-of-Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {alertProducts.length}
          </div>
          <div className="mt-1.5 text-xs text-slate-600">
            {outOfStockCount > 0 ? (
              <span className="text-red-700 font-medium">
                {outOfStockCount} out of stock · {alertProducts.length - outOfStockCount} low stock
              </span>
            ) : (
              <span>All active items above zero</span>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2">
            <span>Outstanding Udhaar</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {formatINR(outstandingUdhaarTotal)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Across {customersWithDuesCount} of {customers.filter((c) => c.active).length} active customers
          </div>
        </div>
      </div>

      {/* Payment Breakdown Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Sales Tender Mix (Selected Window)
          </h3>
          {can('reports:view') && (
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
            >
              <span>Open Full Reports</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-500">Cash Collected</div>
            <div className="mt-1 text-base font-semibold text-slate-900 font-mono tabular-nums">
              {formatINR(paymentMix.cash)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">UPI Collected</div>
            <div className="mt-1 text-base font-semibold text-slate-900 font-mono tabular-nums">
              {formatINR(paymentMix.upi)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Card Collected</div>
            <div className="mt-1 text-base font-semibold text-slate-900 font-mono tabular-nums">
              {formatINR(paymentMix.card)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Issued on Credit (Udhaar)</div>
            <div className="mt-1 text-base font-semibold text-amber-700 font-mono tabular-nums">
              {formatINR(paymentMix.credit)}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Recent Bills & Actionable Inventory Alerts (FR-DASH-03) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Bills */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Invoices</h3>
            {can('invoice:read') && (
              <button
                type="button"
                onClick={() => onNavigate('invoices')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer whitespace-nowrap"
              >
                View All Bills
              </button>
            )}
          </div>

          {recentBills.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600 mb-3">No bills completed yet.</p>
              {can('invoice:create') && (
                <button
                  type="button"
                  onClick={() => onNavigate('pos')}
                  className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  Create First Bill
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentBills.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => onOpenInvoice(inv.id)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-mono font-semibold text-slate-900">
                        {inv.invoiceNo}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-sm text-slate-700 truncate">
                        {inv.customerNameSnapshot}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {formatDateTime(inv.createdAt, tz)} · {inv.lines.length} items · {inv.paymentMethod.toUpperCase()}
                      {inv.status === 'voided' && ' · VOIDED'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-mono font-semibold tabular-nums ${
                        inv.status === 'voided' ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {formatINR(inv.grandTotal)}
                    </div>
                    {inv.creditAmount > 0 && inv.status === 'completed' && (
                      <div className="text-xs font-mono tabular-nums text-amber-700">
                        Due {formatINR(inv.creditAmount)}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Actionable Inventory Alerts + Recent Repayments */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Actionable Inventory Alerts
              </h3>
              {can('stock:read') && (
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer whitespace-nowrap"
                >
                  Open Inventory
                </button>
              )}
            </div>

            {alertProducts.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 text-center">
                All active products are above their minimum stock threshold.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {alertProducts.slice(0, 6).map((prod) => {
                  const isOut = prod.stockQty === 0;
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => {
                        if (onSelectProductForStock) onSelectProductForStock(prod.id);
                        else onNavigate('inventory');
                      }}
                      className="w-full px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {prod.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {prod.productCode} · Min threshold: {prod.lowStockThreshold} {prod.unit}
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2">
                        {isOut ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                            <PackageX className="w-3.5 h-3.5" />
                            <span>Out of Stock (0)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 font-mono tabular-nums">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Low ({prod.stockQty})</span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Credit Repayments */}
          {recentRepayments.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">Recent Udhaar Repayments</h3>
                {can('customer:read') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('customers')}
                    className="text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                  >
                    Ledgers
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100">
                {recentRepayments.map((rep) => {
                  const cust = customers.find((c) => c.id === rep.customerId);
                  return (
                    <div key={rep.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">
                          {cust?.name || 'Customer'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {rep.reference} · {rep.method.toUpperCase()} · {formatDateTime(rep.occurredAt, tz)}
                        </div>
                      </div>
                      <div className="font-mono tabular-nums font-semibold text-emerald-700 shrink-0">
                        +{formatINR(rep.amount)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
