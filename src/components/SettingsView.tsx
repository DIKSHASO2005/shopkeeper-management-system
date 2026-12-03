import React, { useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { PrintFormat, SubscriptionStatus, TaxPolicyMode } from '../types/domain';
import { formatDateTime, formatINR } from '../utils/format';

export const SettingsView: React.FC = () => {
  const {
    activeShop,
    activeSubscription,
    backups,
    updateShopSettings,
    updateSubscriptionPlan,
    triggerBackup,
    restoreFromBackup,
    testCrossTenantAccess,
    simulateSessionExpiry,
    resetDemoDatabase,
  } = useStore();

  const [shopName, setShopName] = useState(activeShop?.settings.shopName || '');
  const [address, setAddress] = useState(activeShop?.settings.address || '');
  const [city, setCity] = useState(activeShop?.settings.city || '');
  const [phone, setPhone] = useState(activeShop?.settings.phone || '');
  const [gstin, setGstin] = useState(activeShop?.settings.gstin || '');
  const [invoicePrefix, setInvoicePrefix] = useState(activeShop?.settings.invoicePrefix || '');
  const [taxConfigured, setTaxConfigured] = useState(activeShop?.settings.taxConfigured ?? true);
  const [taxMode, setTaxMode] = useState<TaxPolicyMode>(activeShop?.settings.taxMode || 'inclusive');
  const [printFormat, setPrintFormat] = useState<PrintFormat>(
    activeShop?.settings.printFormat || 'thermal80'
  );
  const [allowGuestCash, setAllowGuestCash] = useState(
    activeShop?.settings.allowGuestCashSales ?? true
  );
  const [allowAdvanceCredit, setAllowAdvanceCredit] = useState(
    activeShop?.settings.allowAdvanceCredit ?? false
  );
  const [cashierMaxDisc, setCashierMaxDisc] = useState(
    String(activeShop?.settings.roleDiscountLimits.cashier ?? 5)
  );

  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [isolationProbeResult, setIsolationProbeResult] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);

  if (!activeShop) return null;
  const tz = activeShop.settings.timezone || 'Asia/Kolkata';

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateShopSettings({
      shopName,
      address,
      city,
      phone,
      gstin,
      invoicePrefix,
      taxConfigured,
      taxMode,
      printFormat,
      allowGuestCashSales: allowGuestCash,
      allowAdvanceCredit,
      roleDiscountLimits: {
        ...activeShop.settings.roleDiscountLimits,
        cashier: Math.max(0, Math.min(50, parseFloat(cashierMaxDisc) || 0)),
      },
    });
    if (res.ok) {
      setSaveFeedback('Shop profile and tax configuration saved and audited.');
    }
  };

  const handleRunIsolationProbe = () => {
    const res = testCrossTenantAccess('inv_shopb_901');
    setIsolationProbeResult(res.error || 'Unexpected access');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          Shop Settings, Subscription & Backup
        </h2>
        <p className="text-sm text-slate-500">
          Configure tax/invoice policy, subscription status, backup/restore drills, and tenant isolation checks.
        </p>
      </div>

      {/* Shop & Tax Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h3 className="text-sm font-bold text-slate-900">Shop Profile & Tax Policy</h3>
          <span className="text-xs font-mono text-slate-500">Tenant ID: {activeShop.id}</span>
        </div>

        {saveFeedback && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{saveFeedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Shop Name</label>
            <input
              type="text"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN</label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Shop Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">City & PIN</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Prefix</label>
            <input
              type="text"
              required
              value={invoicePrefix}
              onChange={(e) => setInvoicePrefix(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">GST Pricing Mode</label>
            <select
              value={taxMode}
              onChange={(e) => setTaxMode(e.target.value as TaxPolicyMode)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="inclusive">Tax Inclusive (MRP includes GST)</option>
              <option value="exclusive">Tax Exclusive (GST added on subtotal)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Print Format
            </label>
            <select
              value={printFormat}
              onChange={(e) => setPrintFormat(e.target.value as PrintFormat)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="thermal80">80mm Thermal Receipt</option>
              <option value="a4">A4 Tax Invoice</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Cashier Max Discount (%)
            </label>
            <input
              type="number"
              min={0}
              max={50}
              value={cashierMaxDisc}
              onChange={(e) => setCashierMaxDisc(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pt-2 text-xs text-slate-700">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={taxConfigured}
              onChange={(e) => setTaxConfigured(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Tax policy approved & active (uncheck to test billing block)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowGuestCash}
              onChange={(e) => setAllowGuestCash(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Allow guest cash sales without customer record</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowAdvanceCredit}
              onChange={(e) => setAllowAdvanceCredit(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Allow advance credit overpayment</span>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="h-10 px-5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
          >
            Save Configuration
          </button>
        </div>
      </form>

      {/* Subscription & Entitlements (FR-SUB-01, FR-SUB-02) */}
      {activeSubscription && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Shop Subscription Status</h3>
              <p className="text-xs text-slate-500">
                Active Plan: {activeSubscription.planName} ({formatINR(activeSubscription.priceMonthlyInr)}/mo) · Renews {formatDateTime(activeSubscription.currentPeriodEnd, tz)}
              </p>
            </div>
            <span
              className={`text-xs font-semibold uppercase ${
                activeSubscription.status === 'active'
                  ? 'text-emerald-700'
                  : activeSubscription.status === 'grace'
                  ? 'text-amber-700'
                  : 'text-red-700'
              }`}
            >
              Status: {activeSubscription.status}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                { code: 'starter', name: 'Starter Kirana', price: 499, desc: 'For single-counter shops · Up to 1,000 SKUs, 2 staff' },
                { code: 'growth', name: 'Growth Retail', price: 999, desc: 'For busy city groceries · Unlimited SKUs, 5 staff, Udhaar + Reports' },
                { code: 'pro', name: 'Pro Multi-Staff', price: 1999, desc: 'For high-volume stores · Unlimited staff, priority backups & exports' },
              ] as const
            ).map((plan) => {
              const isCurrent = activeSubscription.planCode === plan.code;
              return (
                <div
                  key={plan.code}
                  className={`p-4 rounded-xl border ${
                    isCurrent ? 'border-teal-700 bg-teal-50/30' : 'border-slate-200'
                  } flex flex-col justify-between gap-3`}
                >
                  <div>
                    <div className="font-semibold text-sm text-slate-900">{plan.name}</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {formatINR(plan.price)}
                      <span className="text-xs font-normal text-slate-500">/mo</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5">{plan.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSubscriptionPlan(plan.code, 'active')}
                    className={`h-9 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                      isCurrent
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    {isCurrent ? 'Current Plan' : 'Switch Plan'}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span>Test subscription state banner:</span>
            {(['active', 'grace', 'suspended'] as SubscriptionStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => updateSubscriptionPlan(activeSubscription.planCode, st)}
                className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 capitalize cursor-pointer"
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Backup, Restore & Security Verification (FR-BACK-01, FR-BACK-02, FR-AUTH-04) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <DatabaseBackup className="w-4 h-4 text-teal-700" />
              <h3 className="text-sm font-bold text-slate-900">Backup & Restore Drills</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                const res = triggerBackup();
                if (res.ok && res.data) {
                  setBackupFeedback(`Manual backup ${res.data.id} completed (${res.data.recordCount} records).`);
                }
              }}
              className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer"
            >
              Run Backup Now
            </button>
          </div>

          {backupFeedback && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {backupFeedback}
            </div>
          )}

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
            {backups.map((b) => (
              <div key={b.id} className="p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900">
                    {b.triggeredBy} · <span className="text-emerald-700">{b.status}</span>
                  </div>
                  <div className="text-slate-500 font-mono truncate">{b.storageRef}</div>
                  <div className="text-slate-400">
                    {formatDateTime(b.timestamp, tz)} · {b.recordCount} records
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const res = restoreFromBackup(b.id);
                    if (res.ok) {
                      setBackupFeedback(`Verified controlled restore drill against ${b.id} (logged in Audit Trail).`);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded border border-slate-200 hover:bg-slate-50 font-medium text-slate-700 shrink-0 cursor-pointer"
                >
                  Verify Restore
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Tenant Isolation & Session Security Checks
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            Verify PRD security guardrails: cross-tenant record queries are blocked by resolved{' '}
            <span className="font-mono">shopId</span>, and expired sessions halt protected actions without losing persisted sales.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRunIsolationProbe}
              className="h-9 px-3.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
            >
              Test Cross-Tenant Access (Shop B ID)
            </button>
            <button
              type="button"
              onClick={simulateSessionExpiry}
              className="h-9 px-3.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
            >
              Simulate Session Expiry
            </button>
            <button
              type="button"
              onClick={() => {
                resetDemoDatabase();
                setSaveFeedback('Demo database reset to initial seed state.');
              }}
              className="h-9 px-3.5 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-medium text-red-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Data</span>
            </button>
          </div>

          {isolationProbeResult && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{isolationProbeResult}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
