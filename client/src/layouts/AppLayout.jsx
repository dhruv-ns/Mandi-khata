import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Mic,
  MicOff,
  Package,
  Users,
  ReceiptText,
  BarChart3,
  Settings,
  Menu,
  X,
  Sprout,
  Send,
  CheckCircle2,
  XCircle,
  Sparkles,
  RotateCcw,
  Wifi,
  WifiOff,
  Shield,
  RefreshCw,
  Sun,
  Moon,
} from 'lucide-react';
import { formatINR } from '../utils/format';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', hindi: 'मुख्य पृष्ठ', icon: LayoutDashboard },
  { id: 'assistant', label: 'Voice Assistant', hindi: 'आवाज़ से एंट्री', icon: Mic, highlight: true },
  { id: 'inventory', label: 'Inventory', hindi: 'स्टॉक', icon: Package },
  { id: 'parties', label: 'Parties & Khata', hindi: 'पार्टी खाता', icon: Users },
  { id: 'transactions', label: 'Transactions', hindi: 'लेन-देन', icon: ReceiptText },
  { id: 'reports', label: 'Reports', hindi: 'रिपोर्ट्स', icon: BarChart3 },
  { id: 'settings', label: 'Settings', hindi: 'सेटिंग्स', icon: Settings },
];

function ThemeToggleButton({ isDark, onToggle, compact = false }) {
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DCE4DC] bg-[#E9F0EA] text-[#1B4332] font-semibold transition-colors hover:bg-[#DCE7DD] ${
        compact ? 'p-2 text-xs' : 'px-2.5 py-1.5 text-xs shrink-0'
      }`}
    >
      {isDark ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4" />}
      {!compact && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
}

export default function AppLayout({
  activeTab,
  onNavigate,
  businessName,
  lowStockCount,
  operatorRole = 'owner',
  voice,
  isDark = false,
  onToggleTheme,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelect = (id) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  useEffect(() => {
    if (activeTab !== 'assistant' && voice?.handsFreeAutoSend) {
      const tag = document.activeElement?.tagName;
      if (!tag || !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        voice.focusInput();
      }
    }
  }, [activeTab, voice?.handsFreeAutoSend]);

  const mic = voice?.browserMic;

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#1F2937] flex flex-col lg:flex-row">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#DCE4DC] bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-[#E5ECE5] px-4 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1B4332] text-white shadow-sm">
              <Sprout className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight text-[#1B4332] truncate">Mandi Khata</div>
              <div className="truncate text-xs text-gray-500">{businessName || 'Digital Bahikhata'}</div>
            </div>
          </div>
          {onToggleTheme && <ThemeToggleButton isDark={isDark} onToggle={onToggleTheme} />}
        </div>

        <div className="p-4 space-y-2">
          <button
            onClick={() => handleSelect('assistant')}
            className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-[#C86D3B] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#B35B2B]"
          >
            <Mic className="h-5 w-5" />
            <span>Voice Assistant</span>
          </button>

          {/* Role & Connectivity Status Strip */}
          <div className="flex items-center justify-between gap-1.5 text-[11px]">
            <button
              onClick={() => handleSelect('settings')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold uppercase ${
                operatorRole === 'owner' ? 'bg-emerald-50 text-[#1B4332]' : 'bg-amber-100 text-amber-900'
              }`}
              title="Switch Owner / Munim role in Settings"
            >
              <Shield className="h-3 w-3" />
              {operatorRole}
            </button>
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold ${
                voice?.isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-100 text-rose-700'
              }`}
            >
              {voice?.isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {voice?.isOnline ? 'Online' : 'Offline'}
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#1B4332] text-white shadow-sm'
                    : 'text-[#374151] hover:bg-[#E9F0EA] hover:text-[#1B4332]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>
                    <span className="block leading-tight">{item.label}</span>
                    <span className={`block text-[11px] ${active ? 'text-emerald-100' : 'text-gray-400'}`}>
                      {item.hindi}
                    </span>
                  </span>
                </span>
                {item.id === 'inventory' && lowStockCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      active ? 'bg-amber-400 text-[#1B4332]' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E5ECE5] p-4 text-xs text-gray-500">
          {voice?.offlineQueueCount > 0 ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
              <div className="font-semibold">{voice.offlineQueueCount} Offline Entry Pending</div>
              <button
                type="button"
                onClick={voice.syncOfflineQueue}
                disabled={!voice.isOnline || voice.syncingOffline}
                className="mt-1.5 inline-flex items-center gap-1 rounded bg-[#1B4332] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${voice.syncingOffline ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
            </div>
          ) : (
            <div className="rounded-lg bg-[#E9F0EA] p-3 text-[#1B4332]">
              <div className="font-semibold">7+ Languages • PWA Offline</div>
              <div className="mt-0.5 text-[11px] text-gray-600">
                Built-in Mic + Wispr Flow + Kisan Patti &amp; Arhat Billing.
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#DCE4DC] bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1B4332] text-white">
            <Sprout className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold text-[#1B4332]">Mandi Khata</span>
              <span className="rounded bg-[#E9F0EA] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#1B4332]">
                {operatorRole}
              </span>
            </div>
            <div className="truncate text-[11px] text-gray-500">{businessName || 'Mandi Assistant'}</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!voice?.isOnline && (
            <span className="rounded bg-rose-100 px-2 py-1 text-[10px] font-bold text-rose-700">Offline</span>
          )}
          {onToggleTheme && <ThemeToggleButton isDark={isDark} onToggle={onToggleTheme} compact />}
          <button
            onClick={() => handleSelect('assistant')}
            className="inline-flex items-center gap-1 rounded-lg bg-[#C86D3B] px-3 py-2 text-xs font-semibold text-white"
          >
            <Mic className="h-4 w-4" />
            Voice
          </button>
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg border border-[#DCE4DC] p-2 text-[#1B4332]"
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div className="w-72 h-full bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between border-b pb-3">
              <span className="font-bold text-[#1B4332]">Menu ({operatorRole.toUpperCase()})</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium ${
                      active ? 'bg-[#1B4332] text-white' : 'text-gray-700 hover:bg-[#E9F0EA]'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-8">
        {/* Global Hands-Free Voice Command Bar on non-assistant pages */}
        {activeTab !== 'assistant' && voice && (
          <div className="sticky top-14 lg:top-0 z-20 border-b border-[#DCE4DC] bg-white/95 backdrop-blur-sm px-4 py-2.5 sm:px-6 lg:px-8">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                voice.submitCommand();
              }}
              className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center"
            >
              <div className="relative flex-1">
                <Mic className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C86D3B]" />
                <input
                  ref={(el) => {
                    if (activeTab !== 'assistant') voice.activeInputRef.current = el;
                  }}
                  type="text"
                  value={voice.commandText}
                  onChange={(e) => voice.handleCommandTextChange(e.target.value)}
                  onPaste={(e) => {
                    const pasted = e.clipboardData?.getData('text');
                    if (pasted) {
                      setTimeout(() => voice.handleCommandTextChange(e.target.value, { forceImmediateBurst: true }), 0);
                    }
                  }}
                  placeholder={
                    voice.pendingDraft
                      ? 'Say "Haan save karo", "Nahi 50 kilo", or "Cancel"...'
                      : voice.pendingUndo
                        ? 'Say "Haan reverse karo" or "Cancel"...'
                        : 'Click Mic or use Wispr Flow: "Ramesh ko 60 kilo aloo diye 25 rupaye kilo" / "Ramesh ko 10 crate diye"'
                  }
                  className="w-full rounded-lg border border-[#B5D1BD] bg-[#FAF7F0] pl-9 pr-28 py-2 text-sm text-[#1F2937] placeholder:text-gray-400 focus:border-[#1B4332] focus:bg-white focus:outline-none"
                />
                {voice.autoSendPending && (
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    Auto-sending...
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {mic?.supported && (
                  <button
                    type="button"
                    onClick={() => (mic.listening ? mic.stop() : mic.start())}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold min-h-[38px] ${
                      mic.listening
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-[#C86D3B] text-white hover:bg-[#B35B2B]'
                    }`}
                  >
                    {mic.listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    {mic.listening ? 'Stop Mic' : 'Mic'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => voice.setHandsFreeAutoSend((v) => !v)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-semibold ${
                    voice.handsFreeAutoSend
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-gray-200 bg-gray-100 text-gray-600'
                  }`}
                >
                  Auto-Send: {voice.handsFreeAutoSend ? 'ON' : 'OFF'}
                </button>
                <button type="submit" disabled={voice.submitting || !voice.commandText.trim()} className="mk-btn-primary py-2 min-h-[38px]">
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </div>
            </form>

            {voice.pendingDraft && (
              <div className="mx-auto mt-2 flex max-w-7xl flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1B4332] bg-[#E9F0EA] px-3 py-2 text-xs">
                <div className="flex items-center gap-2 font-medium text-[#1B4332]">
                  <Sparkles className="h-4 w-4 text-[#C86D3B]" />
                  <span>
                    Confirm {voice.pendingDraft.parsed.intent.replace('_', ' ').toUpperCase()}:{' '}
                    {voice.pendingDraft.parsed.party || ''} {voice.pendingDraft.parsed.quantity || ''}{' '}
                    {voice.pendingDraft.parsed.unit || ''} {voice.pendingDraft.parsed.commodity || ''}{' '}
                    {voice.pendingDraft.parsed.totalAmount > 0 ? `— ${formatINR(voice.pendingDraft.parsed.totalAmount)}` : ''}. Say{' '}
                    <strong>&ldquo;Haan&rdquo;</strong> to save or <strong>&ldquo;Cancel&rdquo;</strong>.
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => voice.confirmDraft()} className="rounded bg-[#1B4332] px-2.5 py-1 text-white font-semibold">
                    <CheckCircle2 className="inline h-3.5 w-3.5 mr-1" />
                    Confirm
                  </button>
                  <button onClick={voice.cancelDraft} className="rounded bg-rose-100 px-2.5 py-1 text-rose-700 font-semibold">
                    <XCircle className="inline h-3.5 w-3.5 mr-1" />
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {voice.pendingUndo && (
              <div className="mx-auto mt-2 flex max-w-7xl flex-wrap items-center justify-between gap-2 rounded-lg border border-[#C86D3B] bg-[#FDF3ED] px-3 py-2 text-xs">
                <div className="flex items-center gap-2 font-medium text-[#1F2937]">
                  <RotateCcw className="h-4 w-4 text-[#C86D3B]" />
                  <span>
                    Reverse <strong>{voice.pendingUndo.targetTransaction.receipt_number}</strong> (
                    {formatINR(voice.pendingUndo.targetTransaction.total_amount)})? Say <strong>&ldquo;Haan reverse karo&rdquo;</strong> or{' '}
                    <strong>&ldquo;Cancel&rdquo;</strong>.
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={voice.confirmUndo} className="rounded bg-[#C86D3B] px-2.5 py-1 text-white font-semibold">
                    Confirm Undo
                  </button>
                  <button onClick={voice.dismissUndo} className="rounded bg-gray-200 px-2.5 py-1 text-gray-700 font-semibold">
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">{children}</div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-[#DCE4DC] bg-white py-1.5 lg:hidden">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelect(item.id)}
              className={`flex flex-col items-center justify-center rounded-lg px-2 py-1 text-[11px] font-medium ${
                active ? 'text-[#1B4332] font-semibold' : 'text-gray-500'
              }`}
            >
              <Icon className={`h-5 w-5 mb-0.5 ${item.highlight && !active ? 'text-[#C86D3B]' : ''}`} />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
