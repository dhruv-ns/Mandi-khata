import React, { useCallback, useEffect, useState } from 'react';
import ReceiptModal from './components/ReceiptModal';
import { useTheme } from './hooks/useTheme';
import { useVoiceAssistant } from './hooks/useVoiceAssistant';
import AppLayout from './layouts/AppLayout';
import DashboardPage from './pages/DashboardPage';
import InventoryPage from './pages/InventoryPage';
import PartiesPage from './pages/PartiesPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import TransactionsPage from './pages/TransactionsPage';
import VoiceAssistantPage from './pages/VoiceAssistantPage';
import { api } from './services/api';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [navOptions, setNavOptions] = useState({});
  const [refreshKey, setRefreshKey] = useState(0);
  const [receiptTxId, setReceiptTxId] = useState(null);
  const [closeModalSignal, setCloseModalSignal] = useState(0);
  const [businessName, setBusinessName] = useState('Mandi Khata');
  const [lowStockCount, setLowStockCount] = useState(0);
  const [operatorRole, setOperatorRole] = useState('owner');
  const [settings, setSettings] = useState({});
  const { isDark, toggleTheme } = useTheme();

  const refreshGlobalMeta = useCallback(() => {
    api
      .getDashboard()
      .then((res) => {
        if (res.business?.name) setBusinessName(res.business.name);
        if (res.operatorRole) setOperatorRole(res.operatorRole);
        setLowStockCount(res.kpis?.lowStockCount || 0);
      })
      .catch(() => {});

    api
      .getSettings()
      .then((res) => {
        if (res.settings) setSettings(res.settings);
        if (res.operatorRole) setOperatorRole(res.operatorRole);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshGlobalMeta();
  }, [refreshGlobalMeta, refreshKey]);

  const handleNavigate = useCallback((tab, options = {}) => {
    setActiveTab(tab);
    setNavOptions(options);
  }, []);

  const handleDataChanged = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const handleCloseModals = useCallback(() => {
    setReceiptTxId(null);
    setCloseModalSignal((s) => s + 1);
  }, []);

  const voice = useVoiceAssistant({
    settings,
    onDataChanged: handleDataChanged,
    onNavigate: handleNavigate,
    onOpenReceipt: (id) => setReceiptTxId(id),
    onCloseModals: handleCloseModals,
  });

  return (
    <AppLayout
      activeTab={activeTab}
      onNavigate={handleNavigate}
      businessName={businessName}
      lowStockCount={lowStockCount}
      operatorRole={operatorRole}
      voice={voice}
      isDark={isDark}
      onToggleTheme={toggleTheme}
    >
      {activeTab === 'dashboard' && (
        <DashboardPage
          onNavigate={handleNavigate}
          onOpenReceipt={(id) => setReceiptTxId(id)}
          refreshKey={refreshKey}
          isDark={isDark}
        />
      )}

      {activeTab === 'assistant' && (
        <VoiceAssistantPage
          voice={voice}
          prefillCommand={navOptions.prefill}
          onClearPrefill={() => setNavOptions({})}
          onOpenReceipt={(id) => setReceiptTxId(id)}
          settings={settings}
        />
      )}

      {activeTab === 'inventory' && (
        <InventoryPage
          openAddOnMount={Boolean(navOptions.openAdd)}
          operatorRole={operatorRole}
          onDataChanged={handleDataChanged}
        />
      )}

      {activeTab === 'parties' && (
        <PartiesPage
          openAddOnMount={Boolean(navOptions.openAdd)}
          openLedgerPartyId={navOptions.openLedgerPartyId || null}
          onClearOpenLedger={() => setNavOptions((o) => ({ ...o, openLedgerPartyId: null }))}
          closeModalSignal={closeModalSignal}
          onDataChanged={handleDataChanged}
        />
      )}

      {activeTab === 'transactions' && (
        <TransactionsPage
          onOpenReceipt={(id) => setReceiptTxId(id)}
          onDataChanged={handleDataChanged}
          refreshKey={refreshKey}
          operatorRole={operatorRole}
          voice={voice}
          settings={settings}
        />
      )}

      {activeTab === 'reports' && <ReportsPage refreshKey={refreshKey} isDark={isDark} />}

      {activeTab === 'settings' && (
        <SettingsPage
          operatorRole={operatorRole}
          onRoleChanged={(role) => {
            setOperatorRole(role);
            handleDataChanged();
          }}
          onSettingsUpdated={(res) => {
            if (res.business?.name) setBusinessName(res.business.name);
            if (res.settings) setSettings(res.settings);
          }}
        />
      )}

      <ReceiptModal transactionId={receiptTxId} onClose={() => setReceiptTxId(null)} />
    </AppLayout>
  );
}
