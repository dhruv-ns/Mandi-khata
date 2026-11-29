import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Clock,
  IndianRupee,
  Mic,
  Package,
  Plus,
  ReceiptText,
  RefreshCw,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import { readOfflineSnapshot, saveOfflineSnapshot } from '../services/offlineQueue';
import { formatDateTime, formatINR, TX_TYPE_META } from '../utils/format';

export default function DashboardPage({ onNavigate, onOpenReceipt, refreshKey, isDark = false }) {
  const [data, setData] = useState(() => readOfflineSnapshot('dashboard', null));
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState('');

  const loadDashboard = () => {
    setLoading(true);
    setError('');
    api
      .getDashboard()
      .then((res) => {
        setData(res);
        saveOfflineSnapshot('dashboard', res);
      })
      .catch((err) => {
        const cached = readOfflineSnapshot('dashboard', null);
        if (cached) setData(cached);
        else setError(err.message);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, [refreshKey]);

  if (loading && !data) {
    return <div className="py-16 text-center text-sm text-gray-500">Loading Mandi Khata dashboard...</div>;
  }

  if (error && !data) {
    return (
      <div className="mk-card p-6 text-center">
        <p className="text-sm text-rose-700">{error}</p>
        <button onClick={loadDashboard} className="mk-btn-secondary mt-3">
          Retry
        </button>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const recentTransactions = data?.recentTransactions || [];
  const inventoryOverview = data?.inventoryOverview || [];
  const activityChart = (data?.activityChart || []).map((row) => ({
    ...row,
    label: row.day?.slice(5) || row.day,
  }));

  const cards = [
    {
      title: 'Total Inventory Value',
      value: formatINR(kpis.totalInventoryValue),
      sub: `${kpis.totalCommodities || 0} commodities • ${kpis.lowStockCount || 0} low stock`,
      icon: Package,
      tone: 'bg-[#E9F0EA] text-[#1B4332]',
    },
    {
      title: 'Total Receivables (Lena Hai)',
      value: formatINR(kpis.totalReceivables),
      sub: `${kpis.totalActiveParties || 0} active parties • ${kpis.cratesDue || 0} crates due`,
      icon: ArrowDownLeft,
      tone: 'bg-emerald-50 text-emerald-700',
    },
    {
      title: 'Total Payables (Dena Hai)',
      value: formatINR(kpis.totalPayables),
      sub: 'Due to suppliers & kisans',
      icon: ArrowUpRight,
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      title: "Today's Sales",
      value: formatINR(kpis.todaySales),
      sub: `${kpis.todayTxCount || 0} entries today`,
      icon: TrendingUp,
      tone: 'bg-teal-50 text-teal-700',
    },
    {
      title: "Today's Purchases",
      value: formatINR(kpis.todayPurchases),
      sub: 'Stock & Kisan Patti today',
      icon: Wallet,
      tone: 'bg-orange-50 text-[#C86D3B]',
    },
    {
      title: "Today's Cash in Hand",
      value: formatINR(kpis.todayCashInHand),
      sub: `In ${formatINR(kpis.todayCashIn)} • Out ${formatINR(kpis.todayCashOut)}`,
      icon: Banknote,
      tone: 'bg-emerald-50 text-[#1B4332]',
    },
    {
      title: 'Overdue Payments (>7 Days)',
      value: formatINR(kpis.overdueAmount),
      sub:
        kpis.overduePartiesCount > 0
          ? `${kpis.overduePartiesCount} party(s) pending >7 days`
          : 'No overdue receivables >7 days',
      icon: Clock,
      tone: kpis.overduePartiesCount > 0 ? 'bg-rose-50 text-rose-700' : 'bg-[#E9F0EA] text-[#1B4332]',
    },
    {
      title: 'Active Parties & Khata',
      value: String(kpis.totalActiveParties || 0),
      sub: 'Customers, Suppliers & Kisans',
      icon: Users,
      tone: 'bg-[#E9F0EA] text-[#1B4332]',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Responsive Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-[#1B4332] truncate">Business Overview (मुख्य पृष्ठ)</h1>
          <p className="text-sm text-gray-600 truncate">
            {data?.business?.name} {data?.business?.mandi_name ? `• ${data.business.mandi_name}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <button onClick={loadDashboard} className="mk-btn-secondary flex-1 sm:flex-initial text-xs sm:text-sm">
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button onClick={() => onNavigate('assistant')} className="mk-btn-accent flex-1 sm:flex-initial text-xs sm:text-sm">
            <Mic className="h-4 w-4" />
            Record Entry
          </button>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <button
          onClick={() => onNavigate('assistant')}
          className="mk-card flex items-center gap-2.5 p-3.5 text-left transition-colors hover:border-[#1B4332] hover:bg-[#E9F0EA]/60"
        >
          <Mic className="h-5 w-5 shrink-0 text-[#C86D3B]" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1B4332] truncate">Record Entry</div>
            <div className="text-[11px] text-gray-500 truncate">Mic / Wispr Flow</div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('parties', { openAdd: true })}
          className="mk-card flex items-center gap-2.5 p-3.5 text-left transition-colors hover:border-[#1B4332] hover:bg-[#E9F0EA]/60"
        >
          <UserPlus className="h-5 w-5 shrink-0 text-[#1B4332]" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1B4332] truncate">Add Party</div>
            <div className="text-[11px] text-gray-500 truncate">Buyer / Kisan</div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('inventory', { openAdd: true })}
          className="mk-card flex items-center gap-2.5 p-3.5 text-left transition-colors hover:border-[#1B4332] hover:bg-[#E9F0EA]/60"
        >
          <Plus className="h-5 w-5 shrink-0 text-[#1B4332]" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1B4332] truncate">Add Stock</div>
            <div className="text-[11px] text-gray-500 truncate">Lot / Mandi Stock</div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('assistant', { prefill: 'Ramesh ka kitna balance hai?' })}
          className="mk-card flex items-center gap-2.5 p-3.5 text-left transition-colors hover:border-[#1B4332] hover:bg-[#E9F0EA]/60"
        >
          <IndianRupee className="h-5 w-5 shrink-0 text-[#1B4332]" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1B4332] truncate">Check Balance</div>
            <div className="text-[11px] text-gray-500 truncate">Ask Party Khata</div>
          </div>
        </button>
        <button
          onClick={() => onNavigate('reports')}
          className="mk-card col-span-2 sm:col-span-1 flex items-center gap-2.5 p-3.5 text-left transition-colors hover:border-[#1B4332] hover:bg-[#E9F0EA]/60"
        >
          <BarChart3 className="h-5 w-5 shrink-0 text-[#1B4332]" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#1B4332] truncate">View Reports</div>
            <div className="text-[11px] text-gray-500 truncate">P&amp;L &amp; Roznamcha</div>
          </div>
        </button>
      </div>

      {/* Business Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="mk-card p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-gray-500">{card.title}</p>
                  <p className="mt-1.5 text-xl sm:text-2xl font-bold text-[#1F2937]">{card.value}</p>
                  <p className="mt-1 text-xs text-gray-500">{card.sub}</p>
                </div>
                <div className={`rounded-xl p-2.5 shrink-0 ${card.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Chart + Inventory Overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="mk-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#1B4332]">Sales &amp; Purchase Activity</h2>
              <p className="text-xs text-gray-500">Last 7 days confirmed transactions (₹)</p>
            </div>
            <button onClick={() => onNavigate('reports')} className="text-xs font-semibold text-[#1B4332] hover:underline">
              Full Report →
            </button>
          </div>
          {activityChart.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-gray-500">
              No sales or purchase data in the last 7 days.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activityChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#26352C' : '#E5ECE5'} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: isDark ? '#A7B5AC' : '#4B5563' }} />
                  <YAxis tick={{ fontSize: 12, fill: isDark ? '#A7B5AC' : '#4B5563' }} />
                  <Tooltip
                    formatter={(val) => formatINR(val)}
                    contentStyle={
                      isDark
                        ? { backgroundColor: '#16201B', borderColor: '#304438', color: '#E8EFEA' }
                        : undefined
                    }
                  />
                  <Legend />
                  <Bar dataKey="sales" name="Sales (₹)" fill={isDark ? '#52B788' : '#1B4332'} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="purchases" name="Purchases / Patti (₹)" fill={isDark ? '#E28E5F' : '#C86D3B'} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="mk-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#1B4332]">Inventory Overview</h2>
              <p className="text-xs text-gray-500">Live mandi stock snapshot</p>
            </div>
            <button onClick={() => onNavigate('inventory')} className="text-xs font-semibold text-[#1B4332] hover:underline">
              Manage →
            </button>
          </div>
          <div className="space-y-3">
            {inventoryOverview.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between rounded-lg border p-3 ${
                  item.is_low_stock ? 'border-amber-300 bg-amber-50/70' : 'border-[#E5ECE5] bg-[#FAF7F0]'
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1F2937]">
                    <span>{item.name}</span>
                    {item.hindi_name && <span className="text-xs font-normal text-gray-500">({item.hindi_name})</span>}
                    {item.is_low_stock === 1 && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}
                  </div>
                  <div className="text-xs text-gray-500">
                    Avg {formatINR(item.avg_rate)}/{item.base_unit} • Value {formatINR(item.stock_value)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-[#1B4332]">
                    {item.stock_qty} {item.base_unit}
                  </div>
                  {item.bori_weight_kg && (
                    <div className="text-[11px] text-gray-500">
                      {(item.stock_qty / item.bori_weight_kg).toFixed(1)} bori
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="mk-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E5ECE5] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#1B4332]">Recent Transactions</h2>
            <p className="text-xs text-gray-500">Latest confirmed and reversed khata entries</p>
          </div>
          <button onClick={() => onNavigate('transactions')} className="text-xs font-semibold text-[#1B4332] hover:underline">
            View All →
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">No transactions recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#E9F0EA]/60 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-4 py-3">Party</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Commodity</th>
                  <th className="px-4 py-3">Quantity</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EE]">
                {recentTransactions.map((tx) => {
                  const meta = TX_TYPE_META[tx.type] || { label: tx.type, badge: 'bg-gray-100 text-gray-700' };
                  return (
                    <tr key={tx.id} className="hover:bg-[#FAF7F0]">
                      <td className="px-4 py-3 font-medium text-[#1F2937]">{tx.party_name || 'Direct Stock'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badge}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-700">{tx.commodity_name || '-'}</td>
                      <td className="px-4 py-3 text-gray-700">{tx.quantity > 0 ? `${tx.quantity} ${tx.unit}` : '-'}</td>
                      <td className="px-4 py-3 font-semibold text-[#1F2937]">{formatINR(tx.total_amount)}</td>
                      <td className="px-4 py-3 text-xs text-gray-500">{formatDateTime(tx.transaction_date)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                            tx.status === 'reversed' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {tx.type !== 'reversal' && (
                          <button
                            onClick={() => onOpenReceipt(tx.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE4DC] px-2.5 py-1 text-xs font-medium text-[#1B4332] hover:bg-[#E9F0EA]"
                          >
                            <ReceiptText className="h-3.5 w-3.5" />
                            Bill
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
