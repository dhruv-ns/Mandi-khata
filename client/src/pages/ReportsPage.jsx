import React, { useEffect, useState } from 'react';
import { Download, Lock, Printer } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import { downloadCsv, formatDateTime, formatINR } from '../utils/format';

export default function ReportsPage({ refreshKey, isDark = false }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [viewMode, setViewMode] = useState('daily');
  const [activeSection, setActiveSection] = useState('overview'); // 'overview' | 'roznamcha' | 'pnl'
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = () => {
    setLoading(true);
    setError('');
    api
      .getReports({ from, to })
      .then(setReport)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadReports();
  }, [from, to, refreshKey]);

  const series = viewMode === 'daily' ? report?.dailySeries || [] : report?.monthlySeries || [];
  const summary = report?.summary || {};
  const commodityStock = report?.commodityStock || [];
  const partyBalances = report?.partyBalances || [];
  const roznamcha = report?.roznamcha || { cashInTotal: 0, cashOutTotal: 0, netCashFlow: 0, entries: [] };
  const pnl = report?.profitAndLoss || {};

  const handleExportSummaryCsv = () => {
    const headers = ['Party', 'Role', 'Receivable (INR)', 'Payable (INR)', 'Crates Due', 'Boris Due'];
    const rows = partyBalances.map((p) => [p.name, p.role, p.receivable, p.payable, p.crates_balance || 0, p.boris_balance || 0]);
    downloadCsv(`mandi-khata-party-balances-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B4332]">Reports, P&amp;L &amp; Roznamcha</h1>
          <p className="text-sm text-gray-600">Sales/Purchase analytics, Profit &amp; Loss, Daybook (Roznamcha), and APMC Cess</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" className="mk-input w-auto text-xs" value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-xs text-gray-500">to</span>
          <input type="date" className="mk-input w-auto text-xs" value={to} onChange={(e) => setTo(e.target.value)} />
          {(from || to) && (
            <button onClick={() => { setFrom(''); setTo(''); }} className="mk-btn-secondary text-xs">
              Reset
            </button>
          )}
          <button onClick={handleExportSummaryCsv} className="mk-btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button onClick={() => window.print()} className="mk-btn-secondary text-xs">
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Sales, Stock & Balances' },
          { id: 'roznamcha', label: 'Roznamcha (Cashbook / Daybook)' },
          { id: 'pnl', label: 'Profit & Loss + APMC Summary' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveSection(t.id)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold min-h-[40px] ${
              activeSection === t.id ? 'bg-[#1B4332] text-white' : 'bg-white border border-[#DCE4DC] text-[#1B4332]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="mk-card p-4">
          <div className="text-xs text-gray-500">Total Sales</div>
          <div className="mt-1 text-xl font-bold text-[#1B4332]">{formatINR(summary.totalSales)}</div>
          <div className="text-xs text-gray-500">{summary.saleCount || 0} bills</div>
        </div>
        <div className="mk-card p-4">
          <div className="text-xs text-gray-500">Total Purchases &amp; Patti</div>
          <div className="mt-1 text-xl font-bold text-[#C86D3B]">{formatINR(summary.totalPurchases)}</div>
          <div className="text-xs text-gray-500">{summary.purchaseCount || 0} bills</div>
        </div>
        <div className="mk-card p-4">
          <div className="text-xs text-gray-500">Arhat Commission Earned</div>
          <div className="mt-1 text-xl font-bold text-emerald-700">{formatINR(summary.totalArhatEarned)}</div>
          <div className="text-xs text-gray-500">APMC Cess: {formatINR(summary.totalApmcCess)}</div>
        </div>
        <div className="mk-card p-4">
          <div className="text-xs text-gray-500">Net Cash Flow (Roznamcha)</div>
          <div className="mt-1 text-xl font-bold text-[#1B4332]">{formatINR(roznamcha.netCashFlow)}</div>
          <div className="text-xs text-gray-500">
            In {formatINR(roznamcha.cashInTotal)} / Out {formatINR(roznamcha.cashOutTotal)}
          </div>
        </div>
      </div>

      {activeSection === 'overview' && (
        <>
          <div className="mk-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#1B4332]">Sales vs Purchases</h2>
                <p className="text-xs text-gray-500">Confirmed business volume in selected range</p>
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setViewMode('daily')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    viewMode === 'daily' ? 'bg-[#1B4332] text-white' : 'bg-[#E9F0EA] text-[#1B4332]'
                  }`}
                >
                  Daily
                </button>
                <button
                  onClick={() => setViewMode('monthly')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    viewMode === 'monthly' ? 'bg-[#1B4332] text-white' : 'bg-[#E9F0EA] text-[#1B4332]'
                  }`}
                >
                  Monthly
                </button>
              </div>
            </div>

            {loading ? (
              <div className="flex h-64 items-center justify-center text-sm text-gray-500">Loading chart...</div>
            ) : series.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-gray-500">
                No transactions exist in this date range.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={series}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#26352C' : '#E5ECE5'} />
                    <XAxis dataKey="period" tick={{ fontSize: 12, fill: isDark ? '#A7B5AC' : '#4B5563' }} />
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

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="mk-card overflow-hidden">
              <div className="border-b border-[#E5ECE5] px-5 py-3.5">
                <h3 className="text-base font-semibold text-[#1B4332]">Party-wise Balances &amp; Crates</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#E9F0EA]/70 text-xs uppercase text-gray-600">
                    <tr>
                      <th className="px-4 py-2.5">Party</th>
                      <th className="px-4 py-2.5 text-right">Receivable</th>
                      <th className="px-4 py-2.5 text-right">Payable</th>
                      <th className="px-4 py-2.5 text-right">Crates</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EE]">
                    {partyBalances.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5 font-medium">{p.name}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                          {p.receivable > 0 ? formatINR(p.receivable) : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-[#C86D3B]">
                          {p.payable > 0 ? formatINR(p.payable) : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-gray-600">{p.crates_balance || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mk-card overflow-hidden">
              <div className="border-b border-[#E5ECE5] px-5 py-3.5">
                <h3 className="text-base font-semibold text-[#1B4332]">Commodity-wise Stock Valuation</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#E9F0EA]/70 text-xs uppercase text-gray-600">
                    <tr>
                      <th className="px-4 py-2.5">Commodity</th>
                      <th className="px-4 py-2.5 text-right">Stock</th>
                      <th className="px-4 py-2.5 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EE]">
                    {commodityStock.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 font-medium">{c.name}</td>
                        <td className="px-4 py-2.5 text-right">{c.stock_qty} {c.base_unit}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-[#1B4332]">{formatINR(c.stock_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {activeSection === 'roznamcha' && (
        <div className="mk-card overflow-hidden">
          <div className="border-b border-[#E5ECE5] px-5 py-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#1B4332]">Roznamcha (Cashbook / Daybook)</h2>
              <p className="text-xs text-gray-500">All confirmed cash inflows and outflows</p>
            </div>
            <div className="text-xs font-semibold">
              In: <span className="text-emerald-700">{formatINR(roznamcha.cashInTotal)}</span> • Out:{' '}
              <span className="text-[#C86D3B]">{formatINR(roznamcha.cashOutTotal)}</span>
            </div>
          </div>
          {roznamcha.entries.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500">No cash movements in selected period.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#E9F0EA]/70 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Party</th>
                    <th className="px-4 py-2.5">Ref / Notes</th>
                    <th className="px-4 py-2.5 text-right">Cash In (Jama)</th>
                    <th className="px-4 py-2.5 text-right">Cash Out (Kharch)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EE]">
                  {roznamcha.entries.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-2.5 text-xs text-gray-500">{formatDateTime(e.payment_date)}</td>
                      <td className="px-4 py-2.5 font-medium">{e.party_name || '-'}</td>
                      <td className="px-4 py-2.5 text-xs text-gray-600">{e.receipt_number || e.notes}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                        {e.direction === 'received' ? formatINR(e.amount) : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[#C86D3B]">
                        {e.direction === 'made' ? formatINR(e.amount) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeSection === 'pnl' && (
        <div className="mk-card p-6">
          {pnl.restricted ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Lock className="h-8 w-8 text-amber-600 mb-2" />
              <h3 className="text-base font-bold text-[#1F2937]">Owner-Only Profit &amp; Loss</h3>
              <p className="mt-1 text-sm text-gray-500">
                Profit &amp; Loss figures are hidden in <strong>Munim</strong> mode. Switch to <strong>Owner</strong> mode in Settings to view.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#1B4332]">Profit &amp; Loss + APMC / Tax Summary</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                <div className="rounded-xl bg-[#FAF7F0] p-4">
                  <div className="text-xs text-gray-500">Gross Sales Revenue</div>
                  <div className="mt-1 text-lg font-bold text-emerald-700">{formatINR(pnl.grossSales)}</div>
                </div>
                <div className="rounded-xl bg-[#FAF7F0] p-4">
                  <div className="text-xs text-gray-500">Purchases &amp; Kisan Pattis</div>
                  <div className="mt-1 text-lg font-bold text-[#C86D3B]">{formatINR(pnl.totalPurchases)}</div>
                </div>
                <div className="rounded-xl bg-[#FAF7F0] p-4">
                  <div className="text-xs text-gray-500">Arhat Commission Earned</div>
                  <div className="mt-1 text-lg font-bold text-[#1B4332]">{formatINR(pnl.arhatEarned)}</div>
                </div>
                <div className="rounded-xl bg-[#FAF7F0] p-4">
                  <div className="text-xs text-gray-500">APMC Cess Recorded</div>
                  <div className="mt-1 text-lg font-bold text-gray-700">{formatINR(pnl.apmcCess)}</div>
                </div>
                <div className="rounded-xl bg-[#FAF7F0] p-4">
                  <div className="text-xs text-gray-500">Perishable Wastage Loss</div>
                  <div className="mt-1 text-lg font-bold text-rose-700">-{formatINR(pnl.wastageLoss)}</div>
                </div>
                <div className="rounded-xl bg-[#E9F0EA] p-4 border border-[#1B4332]/20">
                  <div className="text-xs font-semibold text-[#1B4332]">Net Operating Margin</div>
                  <div className={`mt-1 text-xl font-bold ${pnl.netOperatingProfit >= 0 ? 'text-[#1B4332]' : 'text-rose-700'}`}>
                    {formatINR(pnl.netOperatingProfit)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
