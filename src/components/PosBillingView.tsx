import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Invoice, NavSection, PaymentMethod, Product } from '../types/domain';
import { computeBillTotals, formatINR, round2 } from '../utils/format';

interface PosBillingViewProps {
  onOpenInvoice: (invoice: Invoice) => void;
  onNavigate: (nav: NavSection) => void;
}

interface CartItem {
  productId: string;
  qty: number;
}

export const PosBillingView: React.FC<PosBillingViewProps> = ({
  onOpenInvoice,
  onNavigate,
}) => {
  const {
    products,
    categories,
    customers,
    activeShop,
    activeMembership,
    commitBill,
    lookupInvoiceByIdempotencyKey,
    saveCustomer,
    getCustomerBalance,
    can,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [partialPaidInput, setPartialPaidInput] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(
    () => `bill_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  );

  // Quick customer creation modal
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustError, setNewCustError] = useState<string | null>(null);

  // Feedback & Network Interruption simulation (PRD §11.7)
  const [feedback, setFeedback] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [simulateTimeout, setSimulateTimeout] = useState(false);
  const [pendingRecoveryKey, setPendingRecoveryKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastCompletedInvoice, setLastCompletedInvoice] = useState<Invoice | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  if (!activeShop || !activeMembership) return null;

  const maxDiscount = activeShop.settings.roleDiscountLimits[activeMembership.role] ?? 0;

  const activeProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.productCode.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategoryId, searchQuery]);

  const resolvedCartItems = useMemo(() => {
    return cart
      .map((item) => {
        const product = products.find((p) => p.id === item.productId);
        return product ? { product, qty: item.qty } : null;
      })
      .filter((x): x is { product: Product; qty: number } => x !== null);
  }, [cart, products]);

  const totals = useMemo(
    () => computeBillTotals(resolvedCartItems, discountPercent, activeShop.settings.taxMode),
    [resolvedCartItems, discountPercent, activeShop.settings.taxMode]
  );

  const addProductToCart = (product: Product) => {
    setFeedback(null);
    setLastCompletedInvoice(null);
    if (!product.active) {
      setFeedback({ type: 'error', text: `"${product.name}" is inactive and cannot be added to a new bill.` });
      return;
    }
    if (product.stockQty <= 0) {
      setFeedback({ type: 'error', text: `"${product.name}" is out of stock (0 available).` });
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.productId === product.id);
      if (existing) {
        if (existing.qty + 1 > product.stockQty) {
          setFeedback({
            type: 'error',
            text: `Cannot exceed available stock for "${product.name}" (${product.stockQty} ${product.unit} on hand).`,
          });
          return prev;
        }
        return prev.map((c) => (c.productId === product.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { productId: product.id, qty: 1 }];
    });
  };

  const updateCartQty = (productId: string, newQty: number) => {
    setFeedback(null);
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    if (newQty <= 0) {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      return;
    }
    if (newQty > product.stockQty) {
      setFeedback({
        type: 'error',
        text: `Requested quantity (${newQty}) exceeds available stock (${product.stockQty}) for "${product.name}".`,
      });
      return;
    }
    setCart((prev) => prev.map((c) => (c.productId === productId ? { ...c, qty: newQty } : c)));
  };

  // FR-SEARCH-02: Barcode / SKU Enter-key instant resolve
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find(
      (p) => p.barcode.toLowerCase() === q || p.productCode.toLowerCase() === q
    );
    if (exactMatch) {
      addProductToCart(exactMatch);
      setSearchQuery('');
    } else if (activeProducts.length === 1) {
      addProductToCart(activeProducts[0]);
      setSearchQuery('');
    } else {
      setFeedback({
        type: 'info',
        text: `No exact barcode/SKU match for "${searchQuery.trim()}". Select an item from the list below.`,
      });
    }
  };

  const resetCartForNextBill = () => {
    setCart([]);
    setDiscountPercent(0);
    setPaymentMethod('cash');
    setPartialPaidInput('');
    setSelectedCustomerId('');
    setPendingRecoveryKey(null);
    setIdempotencyKey(`bill_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  };

  const handleCheckoutSubmit = (retryOverrideTimeout = false) => {
    if (isSubmitting) return;
    setFeedback(null);
    setIsSubmitting(true);

    const paidNum =
      paymentMethod === 'partial'
        ? round2(parseFloat(partialPaidInput) || 0)
        : paymentMethod === 'credit'
        ? 0
        : totals.grandTotal;

    const res = commitBill({
      idempotencyKey,
      items: cart.map((c) => ({ productId: c.productId, qty: c.qty })),
      discountPercent,
      paymentMethod,
      cashOrDigitalPaidAmount: paidNum,
      customerId: selectedCustomerId || undefined,
      simulateNetworkTimeout: retryOverrideTimeout ? false : simulateTimeout,
    });

    setIsSubmitting(false);

    if (!res.ok) {
      if (res.code === 'NETWORK_TIMEOUT') {
        setPendingRecoveryKey(idempotencyKey);
        return;
      }
      setFeedback({ type: 'error', text: res.error || 'Could not complete bill.' });
      return;
    }

    if (res.data) {
      setLastCompletedInvoice(res.data);
      resetCartForNextBill();
      setSimulateTimeout(false);
    }
  };

  const handleCheckPendingStatus = () => {
    if (!pendingRecoveryKey) return;
    const found = lookupInvoiceByIdempotencyKey(pendingRecoveryKey);
    if (found) {
      setPendingRecoveryKey(null);
      setLastCompletedInvoice(found);
      resetCartForNextBill();
      setFeedback({
        type: 'success',
        text: `Transaction verified as committed (${found.invoiceNo}). Duplicate prevented.`,
      });
    } else {
      setFeedback({
        type: 'info',
        text: 'Transaction was not committed before timeout. Safe to retry with the same submission reference.',
      });
    }
  };

  const handleQuickCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    setNewCustError(null);
    const res = saveCustomer({
      name: newCustName,
      phone: newCustPhone,
      creditLimit: 5000,
      active: true,
    });
    if (!res.ok) {
      setNewCustError(res.error || 'Unable to add customer.');
      return;
    }
    if (res.data) {
      setSelectedCustomerId(res.data.id);
      setNewCustName('');
      setNewCustPhone('');
      setQuickCustOpen(false);
    }
  };

  const activeCustomers = customers.filter((c) => c.active);
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  return (
    <div className="space-y-4">
      {/* Incomplete Tax Configuration Guard (PRD §10) */}
      {!activeShop.settings.taxConfigured && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Billing Blocked: Tax Configuration Incomplete</div>
              <div className="text-xs text-amber-800 mt-0.5">
                Approved GST policy (inclusive/exclusive) must be confirmed in Shop Settings before issuing bills.
              </div>
            </div>
          </div>
          {can('settings:manage') && (
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="h-9 px-3.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              Configure Tax Settings
            </button>
          )}
        </div>
      )}

      {/* Post-sale Confirmation Banner */}
      {lastCompletedInvoice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-emerald-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <div>
              <span className="font-semibold">Sale Completed: </span>
              <span className="font-mono font-bold">{lastCompletedInvoice.invoiceNo}</span>
              <span className="mx-1.5">·</span>
              <span className="font-mono tabular-nums font-semibold">
                {formatINR(lastCompletedInvoice.grandTotal)}
              </span>
              {lastCompletedInvoice.creditAmount > 0 && (
                <span className="ml-2 text-xs text-amber-800">
                  (Udhaar +{formatINR(lastCompletedInvoice.creditAmount)})
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenInvoice(lastCompletedInvoice)}
              className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              View Receipt / Print / WhatsApp
            </button>
          </div>
        </div>
      )}

      {/* Split POS Workspace: Product Search & Grid (Left 7 cols) + Active Cart & Checkout (Right 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Search, Barcode, Categories, Product Grid */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search product name, SKU, or scan barcode (press Enter)..."
                  className="w-full h-11 pl-10 pr-4 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
              <div className="flex items-center gap-1.5 px-3 h-11 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 shrink-0">
                <Barcode className="w-4 h-4 text-slate-500" />
                <span>Scanner Ready</span>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  selectedCategoryId === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Items
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    selectedCategoryId === cat.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Product Touch Grid */}
          {activeProducts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-slate-800">No matching products found</p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing the search query or checking another category.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {activeProducts.map((product) => {
                const isOut = product.stockQty <= 0;
                const isLow = product.stockQty > 0 && product.stockQty <= product.lowStockThreshold;
                const inCartQty = cart.find((c) => c.productId === product.id)?.qty || 0;
                const disabled = !product.active || isOut;

                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addProductToCart(product)}
                    className={`text-left p-4 rounded-xl border transition-colors flex flex-col justify-between min-h-[116px] ${
                      disabled
                        ? 'bg-slate-50 border-slate-200 opacity-70 cursor-not-allowed'
                        : inCartQty > 0
                        ? 'bg-teal-50/40 border-teal-700 cursor-pointer'
                        : 'bg-white border-slate-200 hover:border-teal-700 cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-mono text-slate-500">
                          {product.productCode} · {product.unit}
                        </span>
                        {inCartQty > 0 && (
                          <span className="text-xs font-mono font-bold text-teal-800">
                            ×{inCartQty} in cart
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 text-sm font-semibold text-slate-900 line-clamp-2">
                        {product.name}
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-slate-900 font-mono tabular-nums">
                        {formatINR(product.sellingPrice)}
                      </span>
                      <span
                        className={`text-xs font-medium tabular-nums ${
                          !product.active
                            ? 'text-slate-500'
                            : isOut
                            ? 'text-red-700'
                            : isLow
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {!product.active
                          ? 'Inactive'
                          : isOut
                          ? 'Out of stock'
                          : `${product.stockQty} left`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Active Cart & Checkout Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden lg:sticky lg:top-20">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Active Bill ({cart.reduce((s, c) => s + c.qty, 0)} items)
              </h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={resetCartForNextBill}
                className="text-xs font-medium text-slate-500 hover:text-red-700 cursor-pointer"
              >
                Clear Cart
              </button>
            )}
          </div>

          {feedback && (
            <div
              role="alert"
              className={`mx-4 mt-3 p-3 rounded-lg border text-xs ${
                feedback.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Cart Items */}
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 px-5">
            {resolvedCartItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Tap any in-stock product or scan a barcode to start billing.
              </div>
            ) : (
              resolvedCartItems.map(({ product, qty }) => {
                const lineCalc = totals.lines.find((l) => l.productId === product.id);
                return (
                  <div key={product.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {product.name}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {formatINR(product.sellingPrice)} × {qty} · GST {product.taxSlab}%
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${product.name}`}
                        onClick={() => updateCartQty(product.id, qty - 1)}
                        className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={product.stockQty}
                        value={qty}
                        onChange={(e) => updateCartQty(product.id, parseInt(e.target.value, 10) || 1)}
                        aria-label={`Quantity for ${product.name}`}
                        className="w-12 h-8 text-center font-mono tabular-nums text-xs border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${product.name}`}
                        onClick={() => updateCartQty(product.id, qty + 1)}
                        className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${product.name}`}
                        onClick={() => updateCartQty(product.id, 0)}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="w-20 text-right font-mono tabular-nums text-sm font-semibold text-slate-900 shrink-0">
                      {formatINR(lineCalc?.lineTotal || 0)}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Discount & Customer & Payment Controls */}
          <div className="p-5 border-t border-slate-200 bg-slate-50/70 space-y-4">
            {/* Discount */}
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="pos-discount" className="text-xs font-medium text-slate-700">
                Discount % (Role max: {maxDiscount}%)
              </label>
              <input
                id="pos-discount"
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={discountPercent}
                onChange={(e) => setDiscountPercent(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-24 h-9 px-2.5 text-right font-mono tabular-nums text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>

            {/* Customer Selection */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="pos-customer" className="text-xs font-medium text-slate-700">
                  Customer {paymentMethod === 'credit' || paymentMethod === 'partial' ? '(Required for Udhaar)' : '(Optional)'}
                </label>
                {can('customer:create') && (
                  <button
                    type="button"
                    onClick={() => setQuickCustOpen(true)}
                    className="text-xs font-medium text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>New Customer</span>
                  </button>
                )}
              </div>
              <select
                id="pos-customer"
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
              >
                <option value="">Walk-in Guest Customer</option>
                {activeCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone}) · Bal: {formatINR(getCustomerBalance(c.id))}
                  </option>
                ))}
              </select>
              {selectedCustomer && (
                <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                  Current Udhaar Balance: {formatINR(getCustomerBalance(selectedCustomer.id))}
                </div>
              )}
            </div>

            {/* Payment Method Selector */}
            <div>
              <div className="text-xs font-medium text-slate-700 mb-1.5">Payment Tender</div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {(
                  [
                    { id: 'cash', label: 'Cash' },
                    { id: 'upi', label: 'UPI' },
                    { id: 'card', label: 'Card' },
                    { id: 'credit', label: 'Udhaar' },
                    { id: 'partial', label: 'Partial' },
                  ] as { id: PaymentMethod; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`h-9 px-2 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                      paymentMethod === m.id
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {paymentMethod === 'partial' && (
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="partial-paid" className="text-xs font-medium text-slate-700">
                  Paid Now (Cash/UPI)
                </label>
                <input
                  id="partial-paid"
                  type="number"
                  min={1}
                  step="0.01"
                  value={partialPaidInput}
                  onChange={(e) => setPartialPaidInput(e.target.value)}
                  placeholder="Enter amount"
                  className="w-32 h-9 px-2.5 text-right font-mono tabular-nums text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
            )}

            {/* Totals Summary */}
            <div className="pt-3 border-t border-slate-200 space-y-1 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatINR(totals.subtotal)}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount ({discountPercent}%)</span>
                  <span className="font-mono tabular-nums">-{formatINR(totals.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>GST ({activeShop.settings.taxMode})</span>
                <span className="font-mono tabular-nums">{formatINR(totals.taxTotal)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Grand Total</span>
                <span className="font-mono tabular-nums">{formatINR(totals.grandTotal)}</span>
              </div>
            </div>

            {/* Resilience Test Toggle + Submit CTA */}
            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2 text-[11px] text-slate-500 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={simulateTimeout}
                  onChange={(e) => setSimulateTimeout(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Simulate network timeout on next submit (test idempotent recovery)</span>
              </label>

              <button
                type="button"
                disabled={isSubmitting || cart.length === 0 || !activeShop.settings.taxConfigured}
                onClick={() => handleCheckoutSubmit(false)}
                className="w-full h-11 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? 'Committing Transaction...'
                    : `Complete Bill · ${formatINR(totals.grandTotal)}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Pending / Unknown Network Interruption Recovery Modal (PRD §11.7) */}
      {pendingRecoveryKey && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                <WifiOff className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Transaction Status Unknown (Timeout)
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Do not start a duplicate bill. Check whether reference{' '}
                  <span className="font-mono font-semibold">{pendingRecoveryKey}</span> was committed, or retry safely using the same idempotency key.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={handleCheckPendingStatus}
                className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Check Status
              </button>
              <button
                type="button"
                onClick={() => handleCheckoutSubmit(true)}
                className="flex-1 h-10 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Safe Retry</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Create Customer Modal */}
      {quickCustOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleQuickCreateCustomer}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Quick Add Customer</h3>
            {newCustError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {newCustError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                placeholder="e.g.Kavita Deshpande"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">10-Digit Mobile</label>
              <input
                type="tel"
                required
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                placeholder="98XXXXXXXX"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuickCustOpen(false)}
                className="h-10 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium cursor-pointer"
              >
                Save & Select
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
