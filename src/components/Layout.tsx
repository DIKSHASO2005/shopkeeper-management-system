import React, { useState } from 'react';
import {
  BarChart3,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Package,
  Plus,
  Receipt,
  Settings,
  ShieldAlert,
  Store,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { NavSection } from '../types/domain';
import { getPermittedNavSections, ROLE_LABELS } from '../utils/rbac';

interface LayoutProps {
  activeNav: NavSection;
  onNavigate: (nav: NavSection) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'pos', label: 'Billing / New Bill', icon: Plus },
  { id: 'invoices', label: 'Bills & Invoices', icon: Receipt },
  { id: 'products', label: 'Products & Categories', icon: Package },
  { id: 'customers', label: 'Customers & Udhaar', icon: Users },
  { id: 'inventory', label: 'Inventory & Alerts', icon: Boxes },
  { id: 'purchases', label: 'Suppliers & Purchases', icon: Truck },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'staff', label: 'Employees & Audit', icon: ClipboardList },
  { id: 'settings', label: 'Shop Settings', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({ activeNav, onNavigate, children }) => {
  const {
    activeUser,
    activeMembership,
    activeShop,
    activeSubscription,
    session,
    products,
    signOut,
    lockSession,
    unlockSession,
    can,
  } = useStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unlockPass, setUnlockPass] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  if (!activeUser || !activeMembership || !activeShop) return null;

  const permittedSections = getPermittedNavSections(activeMembership.role);
  const visibleNav = NAV_ITEMS.filter((item) => permittedSections.includes(item.id));
  const lowOrOutCount = products.filter((p) => p.active && p.stockQty <= p.lowStockThreshold).length;
  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label || 'Workspace';

  const isSessionExpiredOrLocked = Boolean(
    session && (session.locked || Date.now() > session.expiresAt)
  );

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    const res = unlockSession(unlockPass);
    if (!res.ok) {
      setUnlockError(res.error || 'Invalid credentials.');
    } else {
      setUnlockPass('');
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Shop Identity */}
      <div className="px-5 py-4 border-b border-slate-200">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">
              {activeShop.settings.shopName}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {activeShop.settings.city}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'inventory' && lowOrOutCount > 0 && (
                <span className="text-xs font-mono tabular-nums font-semibold text-amber-700 shrink-0">
                  {lowOrOutCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active User & Session Controls */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
        <div>
          <div className="text-xs font-semibold text-slate-900 truncate">{activeUser.name}</div>
          <div className="text-xs text-slate-500 truncate">
            {ROLE_LABELS[activeMembership.role]} · {activeSubscription?.planName || 'Plan'}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={lockSession}
            className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Lock shared counter screen"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock</span>
          </button>
          <button
            type="button"
            onClick={signOut}
            className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-medium text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3 right-3 p-2 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, max 1-2 primary actions on right */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 truncate">
                {activeShop.settings.shopName}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 truncate">{activeNavLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!activeShop.settings.taxConfigured && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0">
                <ShieldAlert className="w-3.5 h-3.5" />
                Tax Setup Incomplete
              </span>
            )}
            {can('invoice:create') && activeNav !== 'pos' && (
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="h-10 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>New Bill</span>
              </button>
            )}
          </div>
        </header>

        {/* Subscription Grace / Suspended Banner (FR-SUB-01) */}
        {activeSubscription && activeSubscription.status !== 'active' && (
          <div
            className={`px-4 sm:px-6 py-2.5 text-sm border-b flex items-center justify-between gap-4 ${
              activeSubscription.status === 'suspended'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <span>
              {activeSubscription.status === 'suspended'
                ? 'Subscription suspended: Please renew your shop plan in Settings to maintain full operations.'
                : 'Subscription in grace period: Your renewal is overdue. Review subscription status in Settings.'}
            </span>
            {can('settings:manage') && (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Manage Plan
              </button>
            )}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Session Expiry / Shared Counter Lock Modal (FR-AUTH-03) */}
      {isSessionExpiredOrLocked && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {session?.locked ? 'Counter Session Locked' : 'Session Expired'}
                </h2>
                <p className="text-xs text-slate-500">
                  {activeUser.name} · {ROLE_LABELS[activeMembership.role]}
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-600 mb-4">
              Re-authenticate to resume without losing your persisted transactions.
            </p>
            {unlockError && (
              <div className="mb-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {unlockError}
              </div>
            )}
            <form onSubmit={handleUnlock} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password (demo hint: <span className="font-mono">{activeUser.passwordHashLabel}</span>)
                </label>
                <input
                  type="password"
                  required
                  value={unlockPass}
                  onChange={(e) => setUnlockPass(e.target.value)}
                  placeholder="Enter password to unlock"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={signOut}
                  className="flex-1 h-10 px-4 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Switch User
                </button>
                <button
                  type="submit"
                  className="flex-1 h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium cursor-pointer"
                >
                  Unlock Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
