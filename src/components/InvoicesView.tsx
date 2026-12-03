import React, { useMemo, useState } from 'react';
import { Receipt, Search } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Invoice } from '../types/domain';
import { formatDateTime, formatINR } from '../utils/format';

interface InvoicesViewProps {
  onOpenInvoice: (invoice: Invoice) => void;
}

type StatusFilter = 'all' | 'paid' | 'credit' | 'voided';

export const InvoicesView: React.FC<InvoicesViewProps> = ({ onOpenInvoice }) => {
  const { invoices, activeShop } = useStore();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const tz = activeShop?.settings.timezone || 'Asia/Kolkata';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter === 'paid' && (inv.status !== 'completed' || inv.creditAmount > 0)) return false;
      if (statusFilter === 'credit' && (inv.status !== 'completed' || inv.creditAmount === 0)) return false;
      if (statusFilter === 'voided' && inv.status !== 'voided') return false;
      if (!q) return true;
      return (
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.customerNameSnapshot.toLowerCase().includes(q) ||
        (inv.customerPhoneSnapshot || '').includes(q)
      );
    });
  }, [invoices, query, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Bills & Invoice History</h2>
          <p className="text-sm text-slate-500">
            Immutable financial snapshots—completed bills preserve sold-time prices, taxes, and line details.
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'All Bills' },
              { id: 'paid', label: 'Fully Paid' },
              { id: 'credit', label: 'With Udhaar' },
              { id: 'voided', label: 'Voided' },
            ] as { id: StatusFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by invoice number, customer name, or mobile..."
            className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <div className="text-sm font-medium text-slate-700">No invoices match your filters</div>
            <p className="text-xs text-slate-500 mt-1">Adjust your search or status filter above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Invoice No</th>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Udhaar Due</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {inv.invoiceNo}
                      {inv.status === 'voided' && (
                        <span className="ml-2 text-[11px] font-sans font-semibold text-red-700">
                          VOIDED
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(inv.createdAt, tz)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{inv.customerNameSnapshot}</div>
                      {inv.customerPhoneSnapshot && (
                        <div className="text-xs text-slate-500 font-mono">
                          {inv.customerPhoneSnapshot}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 uppercase whitespace-nowrap">
                      {inv.paymentMethod} · {inv.lines.length} items
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatINR(inv.grandTotal)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                      {formatINR(inv.paidAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {inv.creditAmount > 0 ? (
                        <span className="font-semibold text-amber-700">{formatINR(inv.creditAmount)}</span>
                      ) : (
                        <span className="text-slate-400">₹0.00</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenInvoice(inv)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-teal-700 hover:text-teal-800 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        Open Receipt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
