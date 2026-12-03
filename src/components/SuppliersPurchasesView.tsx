import React, { useState } from 'react';
import { CheckCircle2, PackageCheck, Plus, Power, Truck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Purchase } from '../types/domain';
import { formatDateTime, formatINR } from '../utils/format';

export const SuppliersPurchasesView: React.FC = () => {
  const {
    suppliers,
    purchases,
    products,
    activeShop,
    can,
    saveSupplier,
    toggleSupplierActive,
    createPurchase,
    receivePurchase,
    cancelPurchase,
  } = useStore();

  const [tab, setTab] = useState<'purchases' | 'suppliers'>('purchases');
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Create Purchase Order modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState(suppliers[0]?.id || '');
  const [poNotes, setPoNotes] = useState('');
  const [poLines, setPoLines] = useState<{ productId: string; orderedQty: number; unitCost: number }[]>([
    { productId: products[0]?.id || '', orderedQty: 10, unitCost: products[0]?.costPrice || 100 },
  ]);
  const [poError, setPoError] = useState<string | null>(null);

  // Confirm Receive modal
  const [receivingPo, setReceivingPo] = useState<Purchase | null>(null);
  const [receiveQtys, setReceiveQtys] = useState<Record<string, number>>({});
  const [receiveError, setReceiveError] = useState<string | null>(null);

  // Add Supplier modal
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supGstin, setSupGstin] = useState('');
  const [supError, setSupError] = useState<string | null>(null);

  const tz = activeShop?.settings.timezone || 'Asia/Kolkata';

  const openReceiveModal = (po: Purchase) => {
    const map: Record<string, number> = {};
    po.lines.forEach((l) => {
      map[l.productId] = l.orderedQty;
    });
    setReceiveQtys(map);
    setReceiveError(null);
    setReceivingPo(po);
  };

  const handleCreatePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    setPoError(null);
    const res = createPurchase({
      supplierId: poSupplierId,
      lines: poLines,
      notes: poNotes,
    });
    if (!res.ok) {
      setPoError(res.error || 'Unable to create purchase.');
      return;
    }
    setPoModalOpen(false);
  };

  const handleConfirmReceive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receivingPo) return;
    setReceiveError(null);

    const payload = receivingPo.lines.map((l) => ({
      productId: l.productId,
      receivedQty: receiveQtys[l.productId] ?? l.orderedQty,
    }));

    const res = receivePurchase(receivingPo.id, payload);
    if (!res.ok) {
      setReceiveError(res.error || 'Could not confirm receipt.');
      return;
    }
    setReceivingPo(null);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    setSupError(null);
    const res = saveSupplier({
      name: supName,
      contactName: supContact,
      phone: supPhone,
      gstin: supGstin,
      active: true,
    });
    if (!res.ok) {
      setSupError(res.error || 'Could not save supplier.');
      return;
    }
    setSupModalOpen(false);
    setSupName('');
    setSupContact('');
    setSupPhone('');
    setSupGstin('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Suppliers & Purchase Receiving
          </h2>
          <p className="text-sm text-slate-500">
            Draft or cancelled purchases leave inventory untouched; stock increases only on confirmed receipt.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('purchases')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'purchases'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Purchases ({purchases.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('suppliers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'suppliers'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Suppliers ({suppliers.length})
            </button>
          </div>

          {tab === 'purchases' && can('purchase:create') && (
            <button
              type="button"
              onClick={() => {
                setPoSupplierId(suppliers.find((s) => s.active)?.id || '');
                setPoLines([
                  {
                    productId: products[0]?.id || '',
                    orderedQty: 10,
                    unitCost: products[0]?.costPrice || 100,
                  },
                ]);
                setPoNotes('');
                setPoError(null);
                setPoModalOpen(true);
              }}
              className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>New Purchase</span>
            </button>
          )}

          {tab === 'suppliers' && can('supplier:manage') && (
            <button
              type="button"
              onClick={() => {
                setSupError(null);
                setSupModalOpen(true);
              }}
              className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Supplier</span>
            </button>
          )}
        </div>
      </div>

      {bannerError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {bannerError}
        </div>
      )}

      {tab === 'purchases' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {purchases.length === 0 ? (
            <div className="p-10 text-center">
              <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <div className="text-sm font-medium text-slate-700">No purchase orders yet</div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {purchases.map((po) => (
                <div key={po.id} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">{po.purchaseNo}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-semibold text-slate-900 text-sm">
                          {po.supplierNameSnapshot}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            po.status === 'received'
                              ? 'text-emerald-700'
                              : po.status === 'cancelled'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                          }`}
                        >
                          · {po.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Created {formatDateTime(po.createdAt, tz)} by {po.actorName}
                        {po.receivedAt ? ` · Received ${formatDateTime(po.receivedAt, tz)}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-xs text-slate-500">Total Cost</div>
                        <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                          {formatINR(po.totalCost)}
                        </div>
                      </div>

                      {po.status === 'draft' && can('purchase:receive') && (
                        <button
                          type="button"
                          onClick={() => openReceiveModal(po)}
                          className="h-9 px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Confirm Receipt</span>
                        </button>
                      )}

                      {po.status === 'draft' && can('purchase:create') && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = cancelPurchase(po.id);
                            if (!res.ok) setBannerError(res.error || 'Could not cancel.');
                          }}
                          className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Lines */}
                  <div className="bg-slate-50 rounded-lg border border-slate-200/80 divide-y divide-slate-200/70 text-xs">
                    {po.lines.map((line, i) => (
                      <div key={i} className="px-3.5 py-2 flex items-center justify-between gap-3">
                        <span className="font-medium text-slate-800">{line.productNameSnapshot}</span>
                        <div className="font-mono tabular-nums text-slate-600 flex items-center gap-4">
                          <span>Ordered: {line.orderedQty}</span>
                          <span>
                            Received:{' '}
                            <strong className={po.status === 'received' ? 'text-emerald-700' : ''}>
                              {line.receivedQty}
                            </strong>
                          </span>
                          <span>@ {formatINR(line.unitCost)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Supplier Name</th>
                  <th className="py-3 px-4">Contact Person</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">GSTIN</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4 font-medium text-slate-900">{s.name}</td>
                    <td className="py-3 px-4 text-slate-600">{s.contactName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{s.phone}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">{s.gstin || '—'}</td>
                    <td className="py-3 px-4 text-xs">
                      {s.active ? (
                        <span className="text-emerald-700 font-medium">Active</span>
                      ) : (
                        <span className="text-slate-500">Inactive</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {can('supplier:manage') && (
                        <button
                          type="button"
                          onClick={() => toggleSupplierActive(s.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Power className="w-3 h-3" />
                          <span>{s.active ? 'Deactivate' : 'Activate'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Purchase Order Modal */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreatePurchase}
            className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Create Draft Purchase Order</h3>
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {poError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {poError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
              <select
                required
                value={poSupplierId}
                onChange={(e) => setPoSupplierId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {suppliers
                  .filter((s) => s.active)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700">Order Lines</span>
                <button
                  type="button"
                  onClick={() =>
                    setPoLines((prev) => [
                      ...prev,
                      {
                        productId: products[0]?.id || '',
                        orderedQty: 10,
                        unitCost: products[0]?.costPrice || 100,
                      },
                    ])
                  }
                  className="text-xs font-medium text-teal-700 cursor-pointer"
                >
                  + Add Line
                </button>
              </div>
              {poLines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={line.productId}
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      setPoLines((prev) =>
                        prev.map((l, i) =>
                          i === idx
                            ? {
                                ...l,
                                productId: e.target.value,
                                unitCost: prod?.costPrice ?? l.unitCost,
                              }
                            : l
                        )
                      );
                    }}
                    className="col-span-6 h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                  >
                    {products
                      .filter((p) => p.active)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.stockQty} left)
                        </option>
                      ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={line.orderedQty}
                    onChange={(e) =>
                      setPoLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, orderedQty: parseInt(e.target.value, 10) || 1 } : l
                        )
                      )
                    }
                    placeholder="Qty"
                    className="col-span-2 h-9 px-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={line.unitCost}
                    onChange={(e) =>
                      setPoLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, unitCost: parseFloat(e.target.value) || 0 } : l
                        )
                      )
                    }
                    placeholder="Cost"
                    className="col-span-3 h-9 px-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                  {poLines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPoLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-xs text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={poNotes}
                onChange={(e) => setPoNotes(e.target.value)}
                placeholder="Delivery instructions or bill reference"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="h-10 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
              >
                Save Draft Purchase
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Goods Received Modal */}
      {receivingPo && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReceive}
            className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-teal-700" />
              <h3 className="text-base font-bold text-slate-900">
                Confirm Received Goods · {receivingPo.purchaseNo}
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Verify accepted quantities from <strong>{receivingPo.supplierNameSnapshot}</strong>. Stock will increment once and duplicate receipt is blocked.
            </p>
            {receiveError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {receiveError}
              </div>
            )}

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {receivingPo.lines.map((line) => (
                <div key={line.productId} className="p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">
                      {line.productNameSnapshot}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Ordered: {line.orderedQty} · Cost: {formatINR(line.unitCost)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="text-[11px] text-slate-500">Received:</label>
                    <input
                      type="number"
                      min={0}
                      value={receiveQtys[line.productId] ?? line.orderedQty}
                      onChange={(e) =>
                        setReceiveQtys((prev) => ({
                          ...prev,
                          [line.productId]: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      className="w-20 h-9 px-2 rounded-lg border border-slate-300 text-xs font-mono text-right"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReceivingPo(null)}
                className="h-10 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
              >
                Confirm & Update Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Supplier Modal */}
      {supModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSupplier}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Add Supplier</h3>
            {supError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {supError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Business Name</label>
              <input
                type="text"
                required
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Person</label>
              <input
                type="text"
                required
                value={supContact}
                onChange={(e) => setSupContact(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  type="tel"
                  required
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN (opt.)</label>
                <input
                  type="text"
                  value={supGstin}
                  onChange={(e) => setSupGstin(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSupModalOpen(false)}
                className="h-10 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
              >
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
