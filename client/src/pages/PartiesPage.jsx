import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Box,
  Clock,
  Edit2,
  IndianRupee,
  MessageCircle,
  Phone,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { readOfflineSnapshot, saveOfflineSnapshot } from '../services/offlineQueue';
import { formatDateTime, formatINR } from '../utils/format';

export default function PartiesPage({
  openAddOnMount,
  openLedgerPartyId,
  onClearOpenLedger,
  closeModalSignal,
  onDataChanged,
}) {
  const [subTab, setSubTab] = useState('parties'); // 'parties' | 'ageing'
  const [parties, setParties] = useState(() => readOfflineSnapshot('parties', []));
  const [ageingRows, setAgeingRows] = useState([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [loading, setLoading] = useState(parties.length === 0);
  const [error, setError] = useState('');
  const [modalMode, setModalMode] = useState(null); // 'add' | 'edit' | 'payment' | 'containers'
  const [selectedParty, setSelectedParty] = useState(null);
  const [ledgerData, setLedgerData] = useState(null);
  const [containerData, setContainerData] = useState(null);

  const [form, setForm] = useState({
    name: '',
    aliases: '',
    role: 'customer',
    phone: '',
    whatsapp_number: '',
    address: '',
    opening_balance: '0',
    opening_type: 'receivable',
    credit_limit: '0',
  });
  const [payForm, setPayForm] = useState({ type: 'payment_received', amount: '', notes: '' });
  const [containerForm, setContainerForm] = useState({
    container_type: 'crate',
    direction: 'issued',
    qty: '',
    notes: '',
  });

  const loadParties = () => {
    setLoading(true);
    api
      .getParties({ search, role: roleFilter })
      .then((res) => {
        setParties(res.parties || []);
        if (!search && roleFilter === 'all') {
          saveOfflineSnapshot('parties', res.parties || []);
        }
      })
      .catch((err) => {
        const cached = readOfflineSnapshot('parties', []);
        if (cached.length > 0) setParties(cached);
        else setError(err.message);
      })
      .finally(() => setLoading(false));
  };

  const loadAgeing = () => {
    api
      .getPartyAgeing()
      .then((res) => setAgeingRows(res.ageing || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadParties();
    loadAgeing();
  }, [search, roleFilter]);

  useEffect(() => {
    if (openAddOnMount) {
      openAddModal();
    }
  }, [openAddOnMount]);

  useEffect(() => {
    if (openLedgerPartyId) {
      openLedger({ id: openLedgerPartyId });
      onClearOpenLedger?.();
    }
  }, [openLedgerPartyId]);

  useEffect(() => {
    if (closeModalSignal) {
      setLedgerData(null);
      setContainerData(null);
      setModalMode(null);
    }
  }, [closeModalSignal]);

  const openAddModal = () => {
    setSelectedParty(null);
    setForm({
      name: '',
      aliases: '',
      role: 'customer',
      phone: '',
      whatsapp_number: '',
      address: '',
      opening_balance: '0',
      opening_type: 'receivable',
      credit_limit: '0',
    });
    setModalMode('add');
  };

  const openEditModal = (p) => {
    let aliasText = '';
    try {
      aliasText = JSON.parse(p.aliases || '[]').join(', ');
    } catch {
      aliasText = '';
    }
    setSelectedParty(p);
    setForm({
      name: p.name,
      aliases: aliasText,
      role: p.role,
      phone: p.phone || '',
      whatsapp_number: p.whatsapp_number || '',
      address: p.address || '',
      opening_balance: String(Math.abs(p.opening_balance || 0)),
      opening_type: p.opening_balance < 0 ? 'payable' : 'receivable',
      credit_limit: String(p.credit_limit || 0),
    });
    setModalMode('edit');
  };

  const openLedger = async (p) => {
    setError('');
    try {
      const data = await api.getPartyLedger(p.id);
      setLedgerData(data);
    } catch (err) {
      setError(err.message);
    }
  };

  const openContainers = async (p) => {
    setSelectedParty(p);
    setContainerForm({ container_type: 'crate', direction: 'issued', qty: '', notes: '' });
    setModalMode('containers');
    const data = await api.getPartyContainers(p.id).catch(() => null);
    setContainerData(data);
  };

  const handleSendWhatsAppReminder = async (p) => {
    try {
      const res = await api.getPartyReminder(p.id);
      if (res.reminder?.whatsappUrl) {
        window.open(res.reminder.whatsappUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveParty = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (modalMode === 'add') {
        await api.createParty(form);
      } else {
        await api.updateParty(selectedParty.id, form);
      }
      setModalMode(null);
      loadParties();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.createTransaction({
        type: payForm.type,
        partyId: selectedParty.id,
        amount: Number(payForm.amount),
        notes: payForm.notes,
        source: 'manual',
      });
      setModalMode(null);
      loadParties();
      loadAgeing();
      if (ledgerData?.party?.id === selectedParty.id) {
        openLedger(selectedParty);
      }
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleContainerSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.recordContainerMovement(selectedParty.id, containerForm);
      const data = await api.getPartyContainers(selectedParty.id);
      setContainerData(data);
      setContainerForm({ ...containerForm, qty: '', notes: '' });
      loadParties();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const totalRec = parties.reduce((sum, p) => sum + Number(p.receivable || 0), 0);
  const totalPay = parties.reduce((sum, p) => sum + Number(p.payable || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B4332]">Parties, Crates &amp; Ageing Khata</h1>
          <p className="text-sm text-gray-600">
            Receivables: <strong className="text-emerald-700">{formatINR(totalRec)}</strong> • Payables:{' '}
            <strong className="text-[#C86D3B]">{formatINR(totalPay)}</strong>
          </p>
        </div>
        <button onClick={openAddModal} className="mk-btn-primary">
          <Plus className="h-4 w-4" />
          Add Party
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setSubTab('parties')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold min-h-[40px] ${
            subTab === 'parties' ? 'bg-[#1B4332] text-white' : 'bg-white border border-[#DCE4DC] text-[#1B4332]'
          }`}
        >
          Party Khata &amp; Crates ({parties.length})
        </button>
        <button
          onClick={() => setSubTab('ageing')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold min-h-[40px] ${
            subTab === 'ageing' ? 'bg-[#1B4332] text-white' : 'bg-white border border-[#DCE4DC] text-[#1B4332]'
          }`}
        >
          Udhaar Ageing Report ({ageingRows.length})
        </button>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {subTab === 'parties' ? (
        <>
          <div className="mk-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search trader, kisan, customer, or phone..."
                className="mk-input pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: 'All' },
                { id: 'customer', label: 'Buyers' },
                { id: 'supplier', label: 'Suppliers' },
                { id: 'farmer', label: 'Kisans' },
              ].map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRoleFilter(r.id)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold min-h-[40px] ${
                    roleFilter === r.id ? 'bg-[#1B4332] text-white' : 'bg-[#E9F0EA] text-[#1B4332]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-gray-500">Loading parties...</div>
          ) : parties.length === 0 ? (
            <div className="mk-card p-8 text-center text-sm text-gray-500">No parties found.</div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {parties.map((p) => (
                <div key={p.id} className="mk-card flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-base font-bold text-[#1F2937]">{p.name}</h3>
                          {p.overCreditLimit && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              <AlertTriangle className="h-3 w-3" /> Credit Limit!
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <span className="rounded-full bg-[#E9F0EA] px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#1B4332]">
                            {p.role}
                          </span>
                          {p.overdueOver7 > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              <Clock className="h-3 w-3" /> {p.oldestDays}d overdue
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => openEditModal(p)}
                        className="rounded-lg border border-[#DCE4DC] p-2 text-gray-600 hover:bg-[#E9F0EA]"
                        title="Edit party"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-gray-600">
                      {p.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5" />
                          <span>{p.phone}</span>
                        </div>
                      )}
                      {p.address && <div className="truncate">{p.address}</div>}
                      {p.credit_limit > 0 && (
                        <div className="text-[11px] text-gray-500">Credit Limit: {formatINR(p.credit_limit)}</div>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#FAF7F0] p-3">
                      <div>
                        <div className="text-[11px] text-gray-500">Receivable (Lena)</div>
                        <div className="text-base font-bold text-emerald-700">{formatINR(p.receivable)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-gray-500">Payable (Dena)</div>
                        <div className="text-base font-bold text-[#C86D3B]">{formatINR(p.payable)}</div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between rounded-lg bg-[#E9F0EA]/60 px-3 py-1.5 text-xs">
                      <span className="text-[#1B4332] font-medium">
                        Crates: <strong>{p.crates_balance || 0}</strong> • Boris: <strong>{p.boris_balance || 0}</strong>
                      </span>
                      <button
                        onClick={() => openContainers(p)}
                        className="font-semibold text-[#C86D3B] hover:underline"
                      >
                        Update
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button onClick={() => openLedger(p)} className="mk-btn-primary flex-1 text-xs">
                      <BookOpen className="h-4 w-4" />
                      Khata
                    </button>
                    <button
                      onClick={() => {
                        setSelectedParty(p);
                        setPayForm({
                          type: p.payable > 0 ? 'payment_made' : 'payment_received',
                          amount: '',
                          notes: '',
                        });
                        setModalMode('payment');
                      }}
                      className="mk-btn-secondary text-xs"
                    >
                      <IndianRupee className="h-4 w-4" />
                      Pay
                    </button>
                    {p.receivable > 0 && (
                      <button
                        onClick={() => handleSendWhatsAppReminder(p)}
                        title="Send WhatsApp Payment + UPI Reminder"
                        className="inline-flex items-center justify-center rounded-lg bg-[#1D7A46] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166037] min-h-[44px]"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        /* Ageing Report Table */
        <div className="mk-card overflow-hidden">
          {ageingRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500">No pending receivables!</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#E9F0EA]/70 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Party</th>
                    <th className="px-4 py-3 text-right">Total Lena</th>
                    <th className="px-4 py-3 text-right">0–7 Days</th>
                    <th className="px-4 py-3 text-right">8–15 Days</th>
                    <th className="px-4 py-3 text-right">16–30 Days</th>
                    <th className="px-4 py-3 text-right">30+ Days</th>
                    <th className="px-4 py-3 text-right">Reminder</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EE]">
                  {ageingRows.map((row) => (
                    <tr key={row.partyId} className="hover:bg-[#FAF7F0]">
                      <td className="px-4 py-3">
                        <div className="font-semibold">{row.partyName}</div>
                        {row.overCreditLimit && <span className="text-[11px] font-bold text-rose-700">Over Credit Limit</span>}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[#1B4332]">{formatINR(row.netReceivable)}</td>
                      <td className="px-4 py-3 text-right">{formatINR(row.d0_7)}</td>
                      <td className="px-4 py-3 text-right text-amber-700 font-medium">{formatINR(row.d8_15)}</td>
                      <td className="px-4 py-3 text-right text-orange-700 font-medium">{formatINR(row.d16_30)}</td>
                      <td className="px-4 py-3 text-right text-rose-700 font-bold">{formatINR(row.d30_plus)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleSendWhatsAppReminder({ id: row.partyId })}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1D7A46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166037]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Remind
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Individual Party Ledger Modal */}
      {ledgerData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#DCE4DC] bg-[#1B4332] px-6 py-4 text-white">
              <div>
                <h3 className="text-lg font-bold">{ledgerData.party.name} — Khata Ledger</h3>
                <p className="text-xs text-emerald-100">
                  Net Balance:{' '}
                  <strong>
                    {formatINR(Math.abs(ledgerData.party.net_balance))}{' '}
                    {ledgerData.party.net_balance >= 0 ? 'Dr (Receivable)' : 'Cr (Payable)'}
                  </strong>{' '}
                  • Crates: {ledgerData.party.crates_balance || 0} • Boris: {ledgerData.party.boris_balance || 0}
                </p>
              </div>
              <button onClick={() => setLedgerData(null)} className="rounded-lg p-1.5 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-5">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#E9F0EA] text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-3 py-2.5">Date</th>
                    <th className="px-3 py-2.5">Particulars</th>
                    <th className="px-3 py-2.5 text-right">Debit (Dr)</th>
                    <th className="px-3 py-2.5 text-right">Credit (Cr)</th>
                    <th className="px-3 py-2.5 text-right">Running Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EE]">
                  {ledgerData.entries.map((row) => (
                    <tr key={row.id} className={row.status === 'reversed' ? 'bg-rose-50/40 line-through opacity-70' : ''}>
                      <td className="px-3 py-2.5 text-xs text-gray-500">{formatDateTime(row.date)}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[#1F2937]">{row.particulars}</div>
                        {row.receiptNumber && row.receiptNumber !== '-' && (
                          <div className="font-mono text-[11px] text-gray-400">{row.receiptNumber}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-emerald-700">
                        {row.debit > 0 ? formatINR(row.debit) : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-[#C86D3B]">
                        {row.credit > 0 ? formatINR(row.credit) : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-[#1F2937]">
                        {formatINR(Math.abs(row.runningBalance))} {row.runningBalance >= 0 ? 'Dr' : 'Cr'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Crate & Bori Return Ledger Modal */}
      {modalMode === 'containers' && selectedParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card w-full max-w-lg p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Box className="h-5 w-5 text-[#C86D3B]" />
                <h3 className="text-lg font-bold text-[#1B4332]">Crate &amp; Bori Ledger — {selectedParty.name}</h3>
              </div>
              <button onClick={() => setModalMode(null)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <div className="mb-4 rounded-lg bg-[#E9F0EA] p-3 text-sm text-[#1B4332]">
              Current Balance: <strong>{containerData?.party?.crates_balance ?? selectedParty.crates_balance ?? 0} Crates</strong> •{' '}
              <strong>{containerData?.party?.boris_balance ?? selectedParty.boris_balance ?? 0} Empty Boris</strong>
            </div>
            <form onSubmit={handleContainerSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                className="mk-input"
                value={containerForm.container_type}
                onChange={(e) => setContainerForm({ ...containerForm, container_type: e.target.value })}
              >
                <option value="crate">Plastic Crate</option>
                <option value="bori">Empty Bori</option>
              </select>
              <select
                className="mk-input"
                value={containerForm.direction}
                onChange={(e) => setContainerForm({ ...containerForm, direction: e.target.value })}
              >
                <option value="issued">Issued (Diya)</option>
                <option value="returned">Returned (Wapas)</option>
              </select>
              <input
                type="number"
                required
                min="1"
                placeholder="Qty"
                className="mk-input"
                value={containerForm.qty}
                onChange={(e) => setContainerForm({ ...containerForm, qty: e.target.value })}
              />
              <input
                placeholder="Notes (optional)"
                className="mk-input sm:col-span-2"
                value={containerForm.notes}
                onChange={(e) => setContainerForm({ ...containerForm, notes: e.target.value })}
              />
              <button type="submit" className="mk-btn-primary">Save</button>
            </form>
            {containerData?.movements?.length > 0 && (
              <div className="mt-4 max-h-48 overflow-y-auto border-t pt-3 text-xs space-y-1.5">
                {containerData.movements.map((m) => (
                  <div key={m.id} className="flex justify-between">
                    <span className="capitalize font-medium">
                      {m.qty} {m.container_type} ({m.direction}) {m.notes ? `— ${m.notes}` : ''}
                    </span>
                    <span className="text-gray-400">{formatDateTime(m.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Party Modal */}
      {(modalMode === 'add' || modalMode === 'edit') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card w-full max-w-lg p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1B4332]">
                {modalMode === 'add' ? 'Add New Party' : `Edit ${selectedParty?.name}`}
              </h3>
              <button onClick={() => setModalMode(null)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSaveParty} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Party Name *</label>
                  <input required className="mk-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Role</label>
                  <select className="mk-input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                    <option value="customer">Customer (Buyer)</option>
                    <option value="supplier">Supplier / Trader</option>
                    <option value="farmer">Kisan (Farmer Consignor)</option>
                    <option value="both">Both</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Phone</label>
                  <input className="mk-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">WhatsApp Number (with 91)</label>
                  <input className="mk-input" value={form.whatsapp_number} onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Credit Limit Alert (₹, 0 = none)</label>
                  <input type="number" step="100" className="mk-input" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} />
                </div>
                {modalMode === 'add' && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Opening Balance (₹)</label>
                      <input type="number" step="0.01" className="mk-input" value={form.opening_balance} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Opening Type</label>
                      <select className="mk-input" value={form.opening_type} onChange={(e) => setForm({ ...form, opening_type: e.target.value })}>
                        <option value="receivable">Receivable (Lena Hai)</option>
                        <option value="payable">Payable (Dena Hai)</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Address / Mandi Shop</label>
                <input className="mk-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Voice Nicknames / Aliases (comma separated)</label>
                <input className="mk-input" value={form.aliases} onChange={(e) => setForm({ ...form, aliases: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalMode(null)} className="mk-btn-secondary">Cancel</button>
                <button type="submit" className="mk-btn-primary">Save Party</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Payment Modal */}
      {modalMode === 'payment' && selectedParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card w-full max-w-md p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1B4332]">Record Payment — {selectedParty.name}</h3>
              <button onClick={() => setModalMode(null)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Payment Direction</label>
                <select className="mk-input" value={payForm.type} onChange={(e) => setPayForm({ ...payForm, type: e.target.value })}>
                  <option value="payment_received">Payment Received (Jama / Lena kam hoga)</option>
                  <option value="payment_made">Payment Made (Diya / Dena kam hoga)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Amount (₹) *</label>
                <input type="number" step="0.01" required className="mk-input" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Notes</label>
                <input className="mk-input" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalMode(null)} className="mk-btn-secondary">Cancel</button>
                <button type="submit" className="mk-btn-primary">Save Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
