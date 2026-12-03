import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, PackageX, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { NavSection, Product } from '../types/domain';
import { formatDateTime } from '../utils/format';

interface InventoryViewProps {
  onNavigate: (nav: NavSection) => void;
  initialProductId?: string | null;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  onNavigate,
  initialProductId,
}) => {
  const { products, stockMovements, activeShop, can, adjustStock } = useStore();
  const [alertFilter, setAlertFilter] = useState<'alerts' | 'all'>('alerts');

  // Stock adjustment modal
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(() =>
    initialProductId ? products.find((p) => p.id === initialProductId) || null : null
  );
  const [newQtyInput, setNewQtyInput] = useState<string>(() =>
    adjustTarget ? String(adjustTarget.stockQty) : '0'
  );
  const [reason, setReason] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);

  const tz = activeShop?.settings.timezone || 'Asia/Kolkata';

  const alertItems = useMemo(
    () =>
      products
        .filter((p) => p.active && p.stockQty <= p.lowStockThreshold)
        .sort((a, b) => a.stockQty - b.stockQty),
    [products]
  );

  const displayedProducts = useMemo(() => {
    if (alertFilter === 'alerts') return alertItems;
    return products.filter((p) => p.active).sort((a, b) => a.stockQty - b.stockQty);
  }, [alertFilter, alertItems, products]);

  const openAdjustModal = (p: Product) => {
    setAdjustTarget(p);
    setNewQtyInput(String(p.stockQty));
    setReason('');
    setAdjustError(null);
  };

  const handleConfirmAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setAdjustError(null);

    const parsed = parseInt(newQtyInput, 10);
    const res = adjustStock({
      productId: adjustTarget.id,
      newQty: parsed,
      reason,
    });
    if (!res.ok) {
      setAdjustError(res.error || 'Could not adjust stock.');
      return;
    }
    setAdjustTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Inventory, Alerts & Stock Movements
          </h2>
          <p className="text-sm text-slate-500">
            Every sale, purchase receipt, and manual adjustment is recorded as an immutable movement.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setAlertFilter('alerts')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                alertFilter === 'alerts'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Alerts ({alertItems.length})
            </button>
            <button
              type="button"
              onClick={() => setAlertFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                alertFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Active Stock
            </button>
          </div>
          {can('purchase:create') && (
            <button
              type="button"
              onClick={() => onNavigate('purchases')}
              className="h-9 px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              Receive Purchase
            </button>
          )}
        </div>
      </div>

      {/* Stock Status & Alerts Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            {alertFilter === 'alerts' ? 'Low-Stock & Out-of-Stock Alerts' : 'Active Inventory Levels'}
          </h3>
        </div>

        {displayedProducts.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto mb-2" />
            <div className="text-sm font-medium text-slate-800">No low-stock alerts</div>
            <p className="text-xs text-slate-500 mt-1">
              All active products are currently above their configured threshold.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">On Hand</th>
                  <th className="py-3 px-4 text-right">Min Threshold</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {displayedProducts.map((p) => {
                  const isOut = p.stockQty === 0;
                  const isLow = p.stockQty > 0 && p.stockQty <= p.lowStockThreshold;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {p.productCode} · {p.unit}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {isOut ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                            <PackageX className="w-3.5 h-3.5" />
                            <span>Out of Stock</span>
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Low Stock</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Nominal</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                        {p.stockQty}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                        {p.lowStockThreshold}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {can('stock:adjust') ? (
                          <button
                            type="button"
                            onClick={() => openAdjustModal(p)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-teal-700 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>Adjust Stock</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Read-only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Immutable Stock Movements Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Stock Movements Audit Ledger</h3>
          <span className="text-xs text-slate-500 font-mono">{stockMovements.length} movements</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Product</th>
                <th className="py-2.5 px-4">Movement Type</th>
                <th className="py-2.5 px-4">Ref & Reason</th>
                <th className="py-2.5 px-4 text-right">Delta</th>
                <th className="py-2.5 px-4 text-right">Before → After</th>
                <th className="py-2.5 px-4">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {stockMovements.slice(0, 30).map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                    {formatDateTime(m.occurredAt, tz)}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{m.productNameSnapshot}</td>
                  <td className="py-2.5 px-4 text-slate-600 capitalize">
                    {m.type.replace('_', ' ')}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="font-mono text-slate-700">{m.referenceId}</span>
                    {m.reason && <div className="text-slate-500">{m.reason}</div>}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                      m.qtyDelta > 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                    {m.beforeQty} → {m.afterQty}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{m.actorName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Stock Adjustment Modal (FR-STOCK-05) */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmAdjustment}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">Manual Stock Adjustment</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {adjustTarget.name} ({adjustTarget.productCode}) · Current: {adjustTarget.stockQty}{' '}
                {adjustTarget.unit}
              </p>
            </div>

            {adjustError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {adjustError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                New On-Hand Quantity
              </label>
              <input
                type="number"
                min={0}
                required
                value={newQtyInput}
                onChange={(e) => setNewQtyInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Audit Reason (Required)
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Physical count correction / Damaged pack"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="h-10 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
              >
                Confirm Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
