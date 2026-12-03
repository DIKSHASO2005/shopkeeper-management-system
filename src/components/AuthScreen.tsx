import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, Store } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Role } from '../types/domain';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../utils/rbac';

const DEMO_ACCOUNTS: { role: Role; email: string; pass: string; person: string }[] = [
  { role: 'owner', email: 'rajesh@annapurnamart.in', pass: 'owner123', person: 'Rajesh Kulkarni' },
  { role: 'manager', email: 'sneha@annapurnamart.in', pass: 'manager123', person: 'Sneha Deshmukh' },
  { role: 'cashier', email: 'amit@annapurnamart.in', pass: 'cashier123', person: 'Amit Patil' },
  { role: 'inventory', email: 'vikram@annapurnamart.in', pass: 'stock123', person: 'Vikram Jadhav' },
];

export const AuthScreen: React.FC = () => {
  const { signIn, quickSignInByRole } = useStore();
  const [identifier, setIdentifier] = useState('rajesh@annapurnamart.in');
  const [password, setPassword] = useState('owner123');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = signIn(identifier, password);
    if (!res.ok) {
      setError(res.error || 'Unable to sign in.');
    }
  };

  const handleQuickRole = (role: Role) => {
    setError(null);
    const res = quickSignInByRole(role);
    if (!res.ok) {
      setError(res.error || 'Unable to sign in with this role.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Workspace Value & Sign-in Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  Shopkeeper Management System
                </h1>
                <p className="text-sm text-slate-500">
                  POS Billing · GST Invoices · Inventory · Udhaar Ledger
                </p>
              </div>
            </div>

            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                Sign in to your shop workspace
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Tenant context and role permissions are resolved automatically from your verified shop membership.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-id" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email or Registered Mobile
                </label>
                <input
                  id="auth-id"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. rajesh@annapurnamart.in"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>

              <div>
                <label htmlFor="auth-pass" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-pass"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-11 pl-3.5 pr-11 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-11 px-4 bg-teal-700 hover:bg-teal-800 text-white font-medium text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign In to Workspace
              </button>
            </form>
          </div>

          <div className="mt-8 pt-5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              Strict shopId tenant isolation enforced
            </span>
            <span>Currency: INR · IST (Asia/Kolkata)</span>
          </div>
        </div>

        {/* Right: Role Switcher for Testing RBAC Personas */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-2">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span>Role-Based Access Preview · Annapurna Kirana & Super Mart</span>
            </div>
            <h3 className="text-lg font-semibold text-slate-900">
              Quick Sign-In by Shop Role
            </h3>
            <p className="mt-1 text-sm text-slate-600 mb-5">
              Test every persona from the PRD—notice how navigation, price edits, discount limits, and audit controls adapt per role.
            </p>

            <div className="space-y-3">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.role}
                  type="button"
                  onClick={() => handleQuickRole(acct.role)}
                  className="w-full text-left p-4 rounded-lg border border-slate-200 hover:border-teal-700 hover:bg-teal-50/40 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 group-hover:text-teal-800">
                      {ROLE_LABELS[acct.role]}
                    </span>
                    <span className="text-xs font-mono text-slate-500">
                      {acct.person}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {ROLE_DESCRIPTIONS[acct.role]}
                  </p>
                  <div className="mt-2 text-[11px] font-mono text-slate-400">
                    {acct.email} · pass: {acct.pass}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
            All transactions, stock movements, and udhaar balances persist locally across reloads.
          </div>
        </div>
      </div>
    </div>
  );
};
