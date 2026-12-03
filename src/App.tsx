import React, { useEffect, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { InvoicesView } from './components/InvoicesView';
import { Layout } from './components/Layout';
import { PosBillingView } from './components/PosBillingView';
import { ProductsView } from './components/ProductsView';
import { ReceiptModal } from './components/ReceiptModal';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { StaffAuditView } from './components/StaffAuditView';
import { SuppliersPurchasesView } from './components/SuppliersPurchasesView';
import { StoreProvider, useStore } from './context/StoreContext';
import { Invoice, NavSection } from './types/domain';
import { getPermittedNavSections } from './utils/rbac';

const WorkspaceRouter: React.FC = () => {
  const { activeUser, activeMembership, invoices } = useStore();
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [openedInvoiceId, setOpenedInvoiceId] = useState<string | null>(null);
  const [stockFocusProductId, setStockFocusProductId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeMembership) return;
    const permitted = getPermittedNavSections(activeMembership.role);
    if (!permitted.includes(activeNav)) {
      setActiveNav(permitted[0] || 'dashboard');
    }
  }, [activeMembership, activeNav]);

  if (!activeUser || !activeMembership) {
    return <AuthScreen />;
  }

  const permitted = getPermittedNavSections(activeMembership.role);
  const safeNav = permitted.includes(activeNav) ? activeNav : permitted[0] || 'dashboard';
  const openedInvoice: Invoice | null = openedInvoiceId
    ? invoices.find((i) => i.id === openedInvoiceId) || null
    : null;

  const handleOpenInvoice = (invOrId: Invoice | string) => {
    const id = typeof invOrId === 'string' ? invOrId : invOrId.id;
    setOpenedInvoiceId(id);
  };

  return (
    <Layout activeNav={safeNav} onNavigate={(nav) => {
      setStockFocusProductId(null);
      setActiveNav(nav);
    }}>
      {safeNav === 'dashboard' && (
        <DashboardView
          onNavigate={setActiveNav}
          onOpenInvoice={handleOpenInvoice}
          onSelectProductForStock={(pid) => {
            setStockFocusProductId(pid);
            setActiveNav('inventory');
          }}
        />
      )}
      {safeNav === 'pos' && (
        <PosBillingView onOpenInvoice={handleOpenInvoice} onNavigate={setActiveNav} />
      )}
      {safeNav === 'invoices' && <InvoicesView onOpenInvoice={handleOpenInvoice} />}
      {safeNav === 'products' && <ProductsView />}
      {safeNav === 'customers' && <CustomersView onOpenInvoice={handleOpenInvoice} />}
      {safeNav === 'inventory' && (
        <InventoryView onNavigate={setActiveNav} initialProductId={stockFocusProductId} />
      )}
      {safeNav === 'purchases' && <SuppliersPurchasesView />}
      {safeNav === 'reports' && <ReportsView />}
      {safeNav === 'staff' && <StaffAuditView />}
      {safeNav === 'settings' && <SettingsView />}

      {openedInvoice && (
        <ReceiptModal invoice={openedInvoice} onClose={() => setOpenedInvoiceId(null)} />
      )}
    </Layout>
  );
};

export default function App() {
  return (
    <StoreProvider>
      <WorkspaceRouter />
    </StoreProvider>
  );
}
