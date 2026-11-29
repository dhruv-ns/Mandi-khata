import React, { useEffect, useState } from 'react';
import { Download, Plus, ReceiptText, RotateCcw, Search, X } from 'lucide-react';
import { api } from '../services/api';
import { downloadCsv, formatDateTime, formatINR, TX_TYPE_META } from '../utils/format';

export default function TransactionsPage({
  onOpenReceipt,
  onDataChanged,
  refreshKey,
  operatorRole = 'owner',
  voice,
  settings,
}) {
  const [transactions, setTransactions] = useState([]);
  const [parties, setParties] = useState([]);
  const [commodities, setCommodities] = useState([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [undoTarget, setUndoTarget] = useState(null);
  const [undoReason, setUndoReason] = useState('Trader requested correction / reversal');
  const [reversing, setReversing] = useState(false);

  const [showNewModal, setShowNewModal] = useState(false);
  const [billForm, setBillForm] = useState({
    type: 'farmer_patti',
    partyId: '',
    commodityId: '',
    quantity: '',
    unit: 'kg',
    rate: '',
    paidAmount: '0',
    applyMandiCharges: true,
    arhatPct: settings?.default_arhat_pct || '2',
    hamaliAmount: settings?.default_hamali_per_bori || '10',
    tulaiAmount: settings?.default_tulai_fee || '20',
    bardanAmount: settings?.default_bardan_fee || '0',
    apmcCessPct: settings?.default_apmc_cess_pct || '1',
    peshgiDeducted: '0',
    lotNumber: '',
    vehicleNumber: '',
    cratesIssued: '0',
  });

  const loadTransactions = () => {
    setLoading(true);
    api
      .getTransactions({ search, type: typeFilter, status: statusFilter })
      .then((res) => setTransactions(res.transactions || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTransactions();
  }, [typeFilter, statusFilter, search, refreshKey]);

  useEffect(() => {
    Promise.all([api.getParties(), api.getCommodities()])
      .then(([pRes, cRes]) => {
        setParties(pRes.parties || []);
        setCommodities(cRes.commodities || []);
      })
      .catch(() => {});
  }, []);

  const handleConfirmReverse = async () => {
    if (!undoTarget || reversing) return;
    setReversing(true);
    setError('');
    try {
      await api.reverseTransaction(undoTarget.id, { reason: undoReason, source: 'manual' });
      setUndoTarget(null);
      loadTransactions();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setReversing(false);
    }
  };

  const handleSaveNewBill = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        type: billForm.type,
        partyId: Number(billForm.partyId),
        commodityId: Number(billForm.commodityId),
        quantity: Number(billForm.quantity),
        unit: billForm.unit,
        rate: Number(billForm.rate),
        paidAmount: Number(billForm.paidAmount || 0),
        applyMandiCharges: billForm.applyMandiCharges,
        arhatPct: Number(billForm.arhatPct || 0),
        hamaliAmount: Number(billForm.hamaliAmount || 0),
        tulaiAmount: Number(billForm.tulaiAmount || 0),
        bardanAmount: Number(billForm.bardanAmount || 0),
        apmcCessPct: Number(billForm.apmcCessPct || 0),
        peshgiDeducted: Number(billForm.peshgiDeducted || 0),
        lotNumber: billForm.lotNumber,
        vehicleNumber: billForm.vehicleNumber,
        cratesIssued: Number(billForm.cratesIssued || 0),
        source: 'manual',
      };
      if (voice?.queueOrCommitTransaction) {
        await voice.queueOrCommitTransaction(payload);
      } else {
        await api.createTransaction(payload);
        onDataChanged?.();
      }
      setShowNewModal(false);
      loadTransactions();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Receipt Number', 'Date', 'Type', 'Party', 'Commodity', 'Qty', 'Unit', 'Rate',
      'Subtotal', 'Charges', 'Net Total', 'Paid', 'Balance', 'Source', 'Status', 'Transcript',
    ];
    const rows = transactions.map((tx) => [
      tx.receipt_number,
      tx.transaction_date,
      tx.type,
      tx.party_name || '',
      tx.commodity_name || '',
      tx.quantity,
      tx.unit,
      tx.rate,
      tx.subtotal_amount || tx.total_amount,
      tx.total_charges || 0,
      tx.total_amount,
      tx.paid_amount,
      tx.remaining_amount,
      tx.source,
      tx.status,
      tx.original_transcript || '',
    ]);
    downloadCsv(`mandi-khata-transactions-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B4332]">Transactions, Bijak &amp; Kisan Patti</h1>
          <p className="text-sm text-gray-600">
            Preserves voice transcripts, Arhat/Hamali/APMC charges, and auditable reversals.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExportCsv} className="mk-btn-secondary text-xs sm:text-sm">
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            onClick={() => {
              setBillForm((f) => ({
                ...f,
                partyId: parties[0]?.id || '',
                commodityId: commodities[0]?.id || '',
              }));
              setShowNewModal(true);
            }}
            className="mk-btn-primary text-xs sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            New Kisan Patti / Bijak
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      <div className="mk-card flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search receipt #, party, commodity, or transcript..."
            className="mk-input pl-9"
          />
        </div>
        <select className="mk-input md:w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">All Types</option>
          <option value="sale">Sale (Bijak)</option>
          <option value="farmer_patti">Kisan Patti</option>
          <option value="purchase">Purchase</option>
          <option value="payment_received">Payment In</option>
          <option value="payment_made">Payment Out</option>
          <option value="stock_received">Stock Received</option>
          <option value="reversal">Reversals</option>
        </select>
        <select className="mk-input md:w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Status</option>
          <option value="confirmed">Confirmed</option>
          <option value="reversed">Reversed</option>
        </select>
      </div>

      <div className="mk-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Loading transactions...</div>
        ) : transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">No transactions match your filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#E9F0EA]/70 text-xs uppercase text-gray-600">
                <tr>
                  <th className="px-4 py-3">Receipt &amp; Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Party &amp; Item</th>
                  <th className="px-4 py-3">Net Total / Charges</th>
                  <th className="px-4 py-3">Source &amp; Transcript</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EE]">
                {transactions.map((tx) => {
                  const meta = TX_TYPE_META[tx.type] || { label: tx.type, badge: 'bg-gray-100 text-gray-700' };
                  return (
                    <tr key={tx.id} className={tx.status === 'reversed' ? 'bg-rose-50/30 opacity-75' : 'hover:bg-[#FAF7F0]'}>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-[#1B4332]">{tx.receipt_number}</div>
                        <div className="text-xs text-gray-500">{formatDateTime(tx.transaction_date)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badge}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#1F2937]">{tx.party_name || 'Direct Stock'}</div>
                        <div className="text-xs text-gray-500">
                          {tx.commodity_name
                            ? `${tx.quantity} ${tx.unit} ${tx.commodity_name} @ ${formatINR(tx.rate)}/${tx.rate_unit}`
                            : tx.notes || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#1F2937]">{formatINR(tx.total_amount)}</div>
                        <div className="text-xs text-gray-500">
                          Paid: {formatINR(tx.paid_amount)} • Bal: {formatINR(tx.remaining_amount)}
                        </div>
                        {tx.total_charges > 0 && (
                          <div className="text-[11px] text-[#C86D3B]">Charges: {formatINR(tx.total_charges)}</div>
                        )}
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <span className="inline-block rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gray-600">
                          {tx.source}
                        </span>
                        {tx.original_transcript && (
                          <div className="mt-0.5 truncate text-xs text-gray-500" title={tx.original_transcript}>
                            &ldquo;{tx.original_transcript}&rdquo;
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            tx.status === 'reversed' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {tx.type !== 'reversal' && (
                            <button
                              onClick={() => onOpenReceipt(tx.id)}
                              className="rounded-lg border border-[#DCE4DC] px-2.5 py-1.5 text-xs font-medium text-[#1B4332] hover:bg-[#E9F0EA]"
                              title="Open Thermal Print / UPI QR / WhatsApp Receipt"
                            >
                              <ReceiptText className="h-4 w-4" />
                            </button>
                          )}
                          {tx.status === 'confirmed' && tx.type !== 'reversal' && operatorRole === 'owner' && (
                            <button
                              onClick={() => setUndoTarget(tx)}
                              className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                              title="Reverse / Undo Transaction (Owner only)"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Kisan Patti / Bijak Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1B4332]">Create Kisan Patti / Buyer Bijak</h3>
              <button onClick={() => setShowNewModal(false)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSaveNewBill} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Document Type</label>
                  <select className="mk-input" value={billForm.type} onChange={(e) => setBillForm({ ...billForm, type: e.target.value })}>
                    <option value="farmer_patti">Kisan Patti (Consignment)</option>
                    <option value="sale">Buyer Bijak (Sale)</option>
                    <option value="purchase">Purchase Bill</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Party / Kisan *</label>
                  <select required className="mk-input" value={billForm.partyId} onChange={(e) => setBillForm({ ...billForm, partyId: e.target.value })}>
                    <option value="">Select party</option>
                    {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Commodity *</label>
                  <select required className="mk-input" value={billForm.commodityId} onChange={(e) => setBillForm({ ...billForm, commodityId: e.target.value })}>
                    <option value="">Select commodity</option>
                    {commodities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Quantity *</label>
                  <input type="number" step="0.01" required className="mk-input" value={billForm.quantity} onChange={(e) => setBillForm({ ...billForm, quantity: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Unit</label>
                  <select className="mk-input" value={billForm.unit} onChange={(e) => setBillForm({ ...billForm, unit: e.target.value })}>
                    <option value="kg">kg</option>
                    <option value="quintal">quintal</option>
                    <option value="bori">bori</option>
                    <option value="ton">ton</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Rate (₹) *</label>
                  <input type="number" step="0.01" required className="mk-input" value={billForm.rate} onChange={(e) => setBillForm({ ...billForm, rate: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Lot Number</label>
                  <input className="mk-input" value={billForm.lotNumber} onChange={(e) => setBillForm({ ...billForm, lotNumber: e.target.value })} placeholder="LOT-101" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Vehicle / Gaadi No.</label>
                  <input className="mk-input" value={billForm.vehicleNumber} onChange={(e) => setBillForm({ ...billForm, vehicleNumber: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Crates Issued</label>
                  <input type="number" min="0" className="mk-input" value={billForm.cratesIssued} onChange={(e) => setBillForm({ ...billForm, cratesIssued: e.target.value })} />
                </div>
              </div>

              <label className="flex items-center gap-2 rounded-lg bg-[#E9F0EA] px-3 py-2 text-xs font-semibold text-[#1B4332]">
                <input
                  type="checkbox"
                  checked={billForm.applyMandiCharges}
                  onChange={(e) => setBillForm({ ...billForm, applyMandiCharges: e.target.checked })}
                  className="h-4 w-4 accent-[#1B4332]"
                />
                Apply Arhat, Hamali, Tulai, Bardan &amp; APMC Cess
              </label>

              {billForm.applyMandiCharges && (
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#FAF7F0] p-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Arhat (%)</label>
                    <input type="number" step="0.1" className="mk-input" value={billForm.arhatPct} onChange={(e) => setBillForm({ ...billForm, arhatPct: e.target.value })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Hamali (₹)</label>
                    <input type="number" step="1" className="mk-input" value={billForm.hamaliAmount} onChange={(e) => setBillForm({ ...billForm, hamaliAmount: e.target.value })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Tulai (₹)</label>
                    <input type="number" step="1" className="mk-input" value={billForm.tulaiAmount} onChange={(e) => setBillForm({ ...billForm, tulaiAmount: e.target.value })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Bardan (₹)</label>
                    <input type="number" step="1" className="mk-input" value={billForm.bardanAmount} onChange={(e) => setBillForm({ ...billForm, bardanAmount: e.target.value })} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">APMC Cess (%)</label>
                    <input type="number" step="0.1" className="mk-input" value={billForm.apmcCessPct} onChange={(e) => setBillForm({ ...billForm, apmcCessPct: e.target.value })} />
                  </div>
                  {billForm.type === 'farmer_patti' && (
                    <div>
                      <label className="mb-1 block text-[11px] font-medium">Peshgi / Advance Deducted (₹)</label>
                      <input type="number" step="1" className="mk-input" value={billForm.peshgiDeducted} onChange={(e) => setBillForm({ ...billForm, peshgiDeducted: e.target.value })} />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">Immediate Payment (Paid ₹)</label>
                <input type="number" step="0.01" className="mk-input" value={billForm.paidAmount} onChange={(e) => setBillForm({ ...billForm, paidAmount: e.target.value })} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowNewModal(false)} className="mk-btn-secondary">Cancel</button>
                <button type="submit" className="mk-btn-primary">Save Bill / Patti</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Undo Confirmation Modal */}
      {undoTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card w-full max-w-md p-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F2937]">Reverse Transaction?</h3>
              <button onClick={() => setUndoTarget(null)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-sm text-gray-600">
              This will create an auditable reversal for <strong>{undoTarget.receipt_number}</strong> (
              {formatINR(undoTarget.total_amount)}) and restore inventory and party balances. History is never deleted.
            </p>
            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-gray-600">Reason</label>
              <input className="mk-input" value={undoReason} onChange={(e) => setUndoReason(e.target.value)} />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setUndoTarget(null)} className="mk-btn-secondary">Cancel</button>
              <button onClick={handleConfirmReverse} disabled={reversing} className="mk-btn-accent">
                {reversing ? 'Reversing...' : 'Confirm Reversal'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
