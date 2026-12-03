import React, { useMemo, useState } from 'react';
import {
  IndianRupee,
  MessageSquare,
  Plus,
  Power,
  Printer,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CreditLedgerEntry, Customer, Invoice, Payment } from '../types/domain';
import { buildWhatsAppShareUrl, formatDateTime, formatINR } from '../utils/format';

interface CustomersViewProps {
  onOpenInvoice: (invoice: Invoice) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({ onOpenInvoice }) => {
  const {
    customers,
    invoices,
    activeShop,
    can,
    getCustomerBalance,
    getCustomerLedger,
    saveCustomer,
    toggleCustomerActive,
    recordRepayment,
  } = useStore();

  const [query, setQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    customers[0]?.id || null
  );

  // Add/Edit customer modal
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custLimit, setCustLimit] = useState('5000');
  const [custError, setCustError] = useState<string | null>(null);

  // Repayment modal state
  const [repayAmount, setRepayAmount] = useState('');
  const [repayMethod, setRepayMethod] = useState<'cash' | 'upi' | 'card'>('upi');
  const [repayNote, setRepayNote] = useState('');
  const [repayError, setRepayError] = useState<string | null>(null);
  const [repayReceipt, setRepayReceipt] = useState<{
    payment: Payment;
    entry: CreditLedgerEntry;
    customer: Customer;
  } | null>(null);

  const tz = activeShop?.settings.timezone || 'Asia/Kolkata';

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.phone.includes(q);
    });
  }, [customers, query]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null;
  const selectedBalance = selectedCustomer ? getCustomerBalance(selectedCustomer.id) : 0;
  const selectedLedger = selectedCustomer ? getCustomerLedger(selectedCustomer.id) : [];
  const selectedInvoices = selectedCustomer
    ? invoices.filter((i) => i.customerId === selectedCustomer.id)
    : [];

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    setCustError(null);
    const res = saveCustomer({
      name: custName,
      phone: custPhone,
      address: custAddress,
      creditLimit: parseFloat(custLimit) || 5000,
      active: true,
    });
    if (!res.ok) {
      setCustError(res.error || 'Could not save customer.');
      return;
    }
    if (res.data) {
      setSelectedCustomerId(res.data.id);
    }
    setCustModalOpen(false);
    setCustName('');
    setCustPhone('');
    setCustAddress('');
  };

  const handleRecordRepayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setRepayError(null);

    const amt = parseFloat(repayAmount);
    const res = recordRepayment({
      customerId: selectedCustomer.id,
      amount: amt,
      method: repayMethod,
      note: repayNote,
    });

    if (!res.ok) {
      setRepayError(res.error || 'Could not record repayment.');
      return;
    }
    if (res.data) {
      setRepayReceipt(res.data);
      setRepayAmount('');
      setRepayNote('');
    }
  };

  const shareRepaymentOnWhatsApp = (receipt: {
    payment: Payment;
    entry: CreditLedgerEntry;
    customer: Customer;
  }) => {
    const msg = [
      `*${activeShop?.settings.shopName || 'Shop'} — Payment Receipt*`,
      `Receipt Ref: ${receipt.payment.reference}`,
      `Customer: ${receipt.customer.name}`,
      `Paid: ${formatINR(receipt.payment.amount)} (${receipt.payment.method.toUpperCase()})`,
      `Remaining Udhaar Balance: ${formatINR(receipt.entry.resultingBalance)}`,
      `Date: ${formatDateTime(receipt.payment.occurredAt, tz)}`,
    ].join('\n');
    const url = buildWhatsAppShareUrl(receipt.customer.phone, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Customers & Udhaar Credit Ledger
          </h2>
          <p className="text-sm text-slate-500">
            Append-only credit charges and repayments reconciled at customer-account level.
          </p>
        </div>

        {can('customer:create') && (
          <button
            type="button"
            onClick={() => {
              setCustError(null);
              setCustModalOpen(true);
            }}
            className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add Customer</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Customer Directory */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search customer name or mobile..."
                className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="p-8 text-center">
              <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <div className="text-sm font-medium text-slate-700">No customers found</div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {filteredCustomers.map((c) => {
                const bal = getCustomerBalance(c.id);
                const isSelected = c.id === selectedCustomerId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCustomerId(c.id);
                      setRepayError(null);
                    }}
                    className={`w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {c.name}
                        </span>
                        {!c.active && (
                          <span className="text-[11px] font-medium text-slate-500">
                            · Deactivated
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-500 mt-0.5">{c.phone}</div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-mono tabular-nums font-bold ${
                          bal > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(bal)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {bal > 0 ? 'Udhaar due' : 'Settled'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Customer Detail, Repayment Form, Ledger & Invoices */}
        <div className="lg:col-span-7 space-y-5">
          {!selectedCustomer ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select a customer account to inspect their credit ledger and record repayments.
            </div>
          ) : (
            <>
              {/* Account Header */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900">{selectedCustomer.name}</h3>
                      <span
                        className={`text-xs font-medium ${
                          selectedCustomer.active ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {selectedCustomer.active ? '· Active Account' : '· Deactivated (Read-only)'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Mobile: <span className="font-mono text-slate-700">{selectedCustomer.phone}</span>
                      {selectedCustomer.address ? ` · ${selectedCustomer.address}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Outstanding Udhaar</div>
                      <div className="text-xl font-bold font-mono tabular-nums text-amber-700">
                        {formatINR(selectedBalance)}
                      </div>
                    </div>
                    {can('customer:deactivate') && (
                      <button
                        type="button"
                        onClick={() => toggleCustomerActive(selectedCustomer.id)}
                        className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{selectedCustomer.active ? 'Deactivate' : 'Reactivate'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Record Partial / Full Repayment (FR-CREDIT-02) */}
                {can('credit:repay') && (
                  <form
                    onSubmit={handleRecordRepayment}
                    className="pt-4 border-t border-slate-200 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">
                        Record Partial or Full Repayment
                      </span>
                      {selectedBalance > 0 && (
                        <button
                          type="button"
                          onClick={() => setRepayAmount(String(selectedBalance))}
                          className="text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                        >
                          Fill Full Balance ({formatINR(selectedBalance)})
                        </button>
                      )}
                    </div>

                    {repayError && (
                      <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                        {repayError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-4 relative">
                        <IndianRupee className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="number"
                          step="0.01"
                          min={0.01}
                          required
                          value={repayAmount}
                          onChange={(e) => setRepayAmount(e.target.value)}
                          placeholder="Amount"
                          className="w-full h-10 pl-8 pr-3 rounded-lg border border-slate-300 text-sm font-mono"
                        />
                      </div>
                      <select
                        value={repayMethod}
                        onChange={(e) => setRepayMethod(e.target.value as 'cash' | 'upi' | 'card')}
                        className="sm:col-span-3 h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                      >
                        <option value="upi">UPI</option>
                        <option value="cash">Cash</option>
                        <option value="card">Card</option>
                      </select>
                      <input
                        type="text"
                        value={repayNote}
                        onChange={(e) => setRepayNote(e.target.value)}
                        placeholder="Note (optional)"
                        className="sm:col-span-3 h-10 px-3 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        type="submit"
                        className="sm:col-span-2 h-10 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        Record
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Chronological Credit Ledger (FR-CREDIT-03) */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Credit Ledger History (Append-Only)
                  </h4>
                  <span className="text-xs text-slate-500 font-mono">
                    {selectedLedger.length} entries
                  </span>
                </div>

                {selectedLedger.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No credit transactions recorded for this customer yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                          <th className="py-2.5 px-4">Date</th>
                          <th className="py-2.5 px-4">Reference & Note</th>
                          <th className="py-2.5 px-4 text-right">Amount</th>
                          <th className="py-2.5 px-4 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {selectedLedger.map((entry) => (
                          <tr key={entry.id}>
                            <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                              {formatDateTime(entry.occurredAt, tz)}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="font-mono font-semibold text-slate-900">
                                {entry.reference} · {entry.type.replace('_', ' ')}
                              </div>
                              {entry.note && <div className="text-slate-500">{entry.note}</div>}
                            </td>
                            <td
                              className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                entry.amount > 0 ? 'text-amber-700' : 'text-emerald-700'
                              }`}
                            >
                              {entry.amount > 0 ? `+${formatINR(entry.amount)}` : formatINR(entry.amount)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                              {formatINR(entry.resultingBalance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Linked Customer Invoices */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Customer Bills ({selectedInvoices.length})
                  </h4>
                </div>
                {selectedInvoices.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No bills linked to this customer account.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {selectedInvoices.map((inv) => (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => onOpenInvoice(inv)}
                        className="w-full px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 text-left text-xs cursor-pointer"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-900">{inv.invoiceNo}</span>
                          <span className="text-slate-500 ml-2">
                            {formatDateTime(inv.createdAt, tz)}
                          </span>
                        </div>
                        <div className="font-mono tabular-nums font-semibold text-slate-900">
                          {formatINR(inv.grandTotal)}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      {custModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCustomer}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Create Customer Account</h3>
            {custError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {custError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name</label>
              <input
                type="text"
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">10-Digit Mobile</label>
              <input
                type="tel"
                required
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address / Society</label>
              <input
                type="text"
                value={custAddress}
                onChange={(e) => setCustAddress(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Credit Limit (₹)</label>
              <input
                type="number"
                min={0}
                value={custLimit}
                onChange={(e) => setCustLimit(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCustModalOpen(false)}
                className="h-10 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
              >
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Receipt Modal (FR-CREDIT-04) */}
      {repayReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between no-print">
              <h3 className="text-sm font-bold text-slate-900">
                Payment Receipt · {repayReceipt.payment.reference}
              </h3>
              <button
                type="button"
                onClick={() => setRepayReceipt(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 print-receipt-area space-y-3 text-sm">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <div className="font-bold text-slate-900">{activeShop?.settings.shopName}</div>
                <div className="text-xs text-slate-500">Udhaar Repayment Receipt</div>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Receipt Reference</span>
                  <span className="font-mono font-semibold">{repayReceipt.payment.reference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Customer</span>
                  <span className="font-medium">{repayReceipt.customer.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Date</span>
                  <span>{formatDateTime(repayReceipt.payment.occurredAt, tz)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Mode</span>
                  <span className="uppercase font-medium">{repayReceipt.payment.method}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-emerald-700">
                  <span>Amount Paid</span>
                  <span className="font-mono tabular-nums">{formatINR(repayReceipt.payment.amount)}</span>
                </div>
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>Remaining Udhaar</span>
                  <span className="font-mono tabular-nums">
                    {formatINR(repayReceipt.entry.resultingBalance)}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3 rounded-lg bg-slate-900 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => shareRepaymentOnWhatsApp(repayReceipt)}
                className="h-9 px-3 rounded-lg bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
