import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Droplets,
  Edit2,
  History,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { readOfflineSnapshot, saveOfflineSnapshot } from '../services/offlineQueue';
import { formatDateTime, formatINR } from '../utils/format';

export default function InventoryPage({ openAddOnMount, operatorRole = 'owner', onDataChanged }) {
  const [subTab, setSubTab] = useState('stock'); // 'stock' | 'lots'
  const [commodities, setCommodities] = useState(() => readOfflineSnapshot('commodities', []));
  const [lots, setLots] = useState([]);
  const [parties, setParties] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(commodities.length === 0);
  const [error, setError] = useState('');
  const [modalMode, setModalMode] = useState(null); // 'add' | 'edit' | 'adjust' | 'wastage' | 'lot' | 'movements'
  const [selected, setSelected] = useState(null);
  const [movements, setMovements] = useState([]);
  const [form, setForm] = useState({
    name: '',
    hindi_name: '',
    aliases: '',
    base_unit: 'kg',
    bori_weight_kg: '',
    stock_qty: '',
    avg_rate: '',
    min_stock_threshold: '50',
  });
  const [adjustForm, setAdjustForm] = useState({ qtyChange: '', notes: '' });
  const [wastageForm, setWastageForm] = useState({
    qty: '',
    movementType: 'wastage',
    lotNumber: '',
    notes: 'Perishable spoilage / shrinkage',
  });
  const [lotForm, setLotForm] = useState({
    lot_number: '',
    commodity_id: '',
    supplier_party_id: '',
    vehicle_number: '',
    driver_name: '',
    quantity: '',
    unit: 'kg',
    rate: '',
    notes: '',
  });

  const loadCommodities = () => {
    setLoading(true);
    api
      .getCommodities({ search, status: statusFilter })
      .then((res) => {
        setCommodities(res.commodities || []);
        if (!search && statusFilter === 'all') {
          saveOfflineSnapshot('commodities', res.commodities || []);
        }
      })
      .catch((err) => {
        const cached = readOfflineSnapshot('commodities', []);
        if (cached.length > 0) setCommodities(cached);
        else setError(err.message);
      })
      .finally(() => setLoading(false));
  };

  const loadLots = () => {
    api
      .getLots()
      .then((res) => setLots(res.lots || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadCommodities();
  }, [search, statusFilter]);

  useEffect(() => {
    loadLots();
    api
      .getParties()
      .then((res) => setParties(res.parties || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (openAddOnMount) {
      openAddModal();
    }
  }, [openAddOnMount]);

  const openAddModal = () => {
    setSelected(null);
    setForm({
      name: '',
      hindi_name: '',
      aliases: '',
      base_unit: 'kg',
      bori_weight_kg: '',
      stock_qty: '0',
      avg_rate: '0',
      min_stock_threshold: '50',
    });
    setModalMode('add');
  };

  const openEditModal = (c) => {
    let aliasText = '';
    try {
      aliasText = JSON.parse(c.aliases || '[]').join(', ');
    } catch {
      aliasText = '';
    }
    setSelected(c);
    setForm({
      name: c.name,
      hindi_name: c.hindi_name || '',
      aliases: aliasText,
      base_unit: c.base_unit,
      bori_weight_kg: c.bori_weight_kg ?? '',
      stock_qty: String(c.stock_qty),
      avg_rate: String(c.avg_rate),
      min_stock_threshold: String(c.min_stock_threshold),
    });
    setModalMode('edit');
  };

  const openAdjustModal = (c) => {
    setSelected(c);
    setAdjustForm({ qtyChange: '', notes: 'Physical stock count adjustment' });
    setModalMode('adjust');
  };

  const openWastageModal = (c) => {
    setSelected(c);
    setWastageForm({
      qty: '',
      movementType: 'wastage',
      lotNumber: '',
      notes: 'Perishable spoilage / moisture shrinkage',
    });
    setModalMode('wastage');
  };

  const openLotModal = () => {
    setLotForm({
      lot_number: `LOT-${Date.now().toString().slice(-4)}`,
      commodity_id: commodities[0]?.id || '',
      supplier_party_id: '',
      vehicle_number: '',
      driver_name: '',
      quantity: '',
      unit: 'kg',
      rate: '',
      notes: '',
    });
    setModalMode('lot');
  };

  const openMovementsModal = async (c) => {
    setSelected(c);
    setModalMode('movements');
    const res = await api.getCommodityMovements(c.id).catch(() => ({ movements: [] }));
    setMovements(res.movements || []);
  };

  const handleSaveCommodity = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (modalMode === 'add') {
        await api.createCommodity(form);
      } else {
        await api.updateCommodity(selected.id, form);
      }
      setModalMode(null);
      loadCommodities();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.adjustStock(selected.id, {
        qtyChange: Number(adjustForm.qtyChange),
        notes: adjustForm.notes,
      });
      setModalMode(null);
      loadCommodities();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleWastageSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.recordWastage(selected.id, {
        qty: Number(wastageForm.qty),
        movementType: wastageForm.movementType,
        lotNumber: wastageForm.lotNumber,
        notes: wastageForm.notes,
      });
      setModalMode(null);
      loadCommodities();
      loadLots();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLotSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.createLot(lotForm);
      setModalMode(null);
      loadCommodities();
      loadLots();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (c) => {
    if (!window.confirm(`Delete ${c.name}? This is only allowed if no transactions reference it.`)) return;
    setError('');
    try {
      await api.deleteCommodity(c.id);
      loadCommodities();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const totalValue = commodities.reduce((sum, c) => sum + Number(c.stock_value || 0), 0);
  const lowCount = commodities.filter((c) => c.stock_qty <= c.min_stock_threshold).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B4332]">Inventory, Lots &amp; Wastage</h1>
          <p className="text-sm text-gray-600">
            Stock Value: <strong>{formatINR(totalValue)}</strong> •{' '}
            {lowCount > 0 ? <span className="font-semibold text-amber-700">{lowCount} low-stock item(s)</span> : 'All stock healthy'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={openLotModal} className="mk-btn-accent text-xs sm:text-sm">
            <Truck className="h-4 w-4" />
            New Gaadi / Lot Arrival
          </button>
          <button onClick={openAddModal} className="mk-btn-primary text-xs sm:text-sm">
            <Plus className="h-4 w-4" />
            Add Commodity
          </button>
        </div>
      </div>

      {/* Sub-navigation: Stock vs Lots */}
      <div className="flex gap-2">
        <button
          onClick={() => setSubTab('stock')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold min-h-[40px] ${
            subTab === 'stock' ? 'bg-[#1B4332] text-white' : 'bg-white border border-[#DCE4DC] text-[#1B4332]'
          }`}
        >
          Commodity Stock ({commodities.length})
        </button>
        <button
          onClick={() => setSubTab('lots')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold min-h-[40px] ${
            subTab === 'lots' ? 'bg-[#1B4332] text-white' : 'bg-white border border-[#DCE4DC] text-[#1B4332]'
          }`}
        >
          Lot &amp; Vehicle Arrivals ({lots.length})
        </button>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {subTab === 'stock' ? (
        <>
          <div className="mk-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search commodity (e.g. Aloo, Pyaz, Wheat)..."
                className="mk-input pl-9"
              />
            </div>
            <div className="flex gap-2">
              {['all', 'low', 'ok'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize min-h-[40px] ${
                    statusFilter === st ? 'bg-[#1B4332] text-white' : 'bg-[#E9F0EA] text-[#1B4332]'
                  }`}
                >
                  {st === 'all' ? 'All Items' : st === 'low' ? 'Low Stock' : 'Healthy'}
                </button>
              ))}
            </div>
          </div>

          <div className="mk-card overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-gray-500">Loading commodities...</div>
            ) : commodities.length === 0 ? (
              <div className="p-8 text-center text-sm text-gray-500">No commodities match your filter.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#E9F0EA]/70 text-xs uppercase text-gray-600">
                    <tr>
                      <th className="px-4 py-3">Commodity</th>
                      <th className="px-4 py-3">Available Stock</th>
                      <th className="px-4 py-3">Unit</th>
                      <th className="px-4 py-3">Bori Weight</th>
                      <th className="px-4 py-3">Avg Rate</th>
                      <th className="px-4 py-3">Stock Value</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2EE]">
                    {commodities.map((c) => {
                      const isLow = c.stock_qty <= c.min_stock_threshold;
                      return (
                        <tr key={c.id} className={isLow ? 'bg-amber-50/40' : 'hover:bg-[#FAF7F0]'}>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#1F2937]">{c.name}</div>
                            {c.hindi_name && <div className="text-xs text-gray-500">{c.hindi_name}</div>}
                          </td>
                          <td className="px-4 py-3 font-bold text-[#1B4332]">{c.stock_qty}</td>
                          <td className="px-4 py-3 text-gray-600">{c.base_unit}</td>
                          <td className="px-4 py-3 text-xs text-gray-600">
                            {c.bori_weight_kg ? `${c.bori_weight_kg} kg/bori` : 'Not set'}
                          </td>
                          <td className="px-4 py-3">{formatINR(c.avg_rate)}</td>
                          <td className="px-4 py-3 font-semibold">{formatINR(c.stock_value)}</td>
                          <td className="px-4 py-3">
                            {isLow ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                                <AlertTriangle className="h-3 w-3" /> Low (&le;{c.min_stock_threshold})
                              </span>
                            ) : (
                              <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                                In Stock
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1.5">
                              <button
                                onClick={() => openAdjustModal(c)}
                                title="Adjust stock"
                                className="rounded-lg border border-[#DCE4DC] p-2 text-[#1B4332] hover:bg-[#E9F0EA]"
                              >
                                <PackagePlus className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => openWastageModal(c)}
                                title="Record wastage / moisture cut"
                                className="rounded-lg border border-amber-200 p-2 text-amber-700 hover:bg-amber-50"
                              >
                                <Droplets className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => openMovementsModal(c)}
                                title="Stock movement history"
                                className="rounded-lg border border-[#DCE4DC] p-2 text-gray-600 hover:bg-[#E9F0EA]"
                              >
                                <History className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => openEditModal(c)}
                                title="Edit commodity"
                                className="rounded-lg border border-[#DCE4DC] p-2 text-gray-600 hover:bg-[#E9F0EA]"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              {operatorRole === 'owner' && (
                                <button
                                  onClick={() => handleDelete(c)}
                                  title="Delete commodity (Owner only)"
                                  className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-4 w-4" />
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
        </>
      ) : (
        /* Lots & Vehicle Arrivals Table */
        <div className="mk-card overflow-hidden">
          {lots.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500">No lots or vehicle arrivals recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#E9F0EA]/70 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-4 py-3">Lot #</th>
                    <th className="px-4 py-3">Commodity</th>
                    <th className="px-4 py-3">Supplier / Kisan</th>
                    <th className="px-4 py-3">Vehicle &amp; Driver</th>
                    <th className="px-4 py-3">Initial / Remaining</th>
                    <th className="px-4 py-3">Wastage</th>
                    <th className="px-4 py-3">Arrival Date</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EE]">
                  {lots.map((l) => (
                    <tr key={l.id} className="hover:bg-[#FAF7F0]">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#1B4332]">{l.lot_number}</td>
                      <td className="px-4 py-3 font-semibold">{l.commodity_name}</td>
                      <td className="px-4 py-3 text-gray-700">{l.supplier_name || 'Direct'}</td>
                      <td className="px-4 py-3 text-xs text-gray-600">
                        <div className="font-semibold">{l.vehicle_number || '-'}</div>
                        {l.driver_name && <div>Driver: {l.driver_name}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold text-[#1B4332]">{l.remaining_qty}</span> / {l.initial_qty} {l.base_unit}
                      </td>
                      <td className="px-4 py-3 text-amber-700 font-medium">
                        {l.wastage_qty > 0 ? `${l.wastage_qty} ${l.base_unit}` : '-'}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">{formatDateTime(l.arrival_date)}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                            l.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {l.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Commodity Modal */}
      {(modalMode === 'add' || modalMode === 'edit') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card w-full max-w-lg p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1B4332]">
                {modalMode === 'add' ? 'Add Commodity' : `Edit ${selected?.name}`}
              </h3>
              <button onClick={() => setModalMode(null)} className="p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCommodity} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Name *</label>
                  <input required className="mk-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Hindi Name</label>
                  <input className="mk-input" value={form.hindi_name} onChange={(e) => setForm({ ...form, hindi_name: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Base Unit</label>
                  <select className="mk-input" value={form.base_unit} onChange={(e) => setForm({ ...form, base_unit: e.target.value })}>
                    <option value="kg">Kilogram (kg)</option>
                    <option value="piece">Piece / Crate</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Bori Weight (kg per bori)</label>
                  <input
                    type="number"
                    step="0.1"
                    className="mk-input"
                    value={form.bori_weight_kg}
                    onChange={(e) => setForm({ ...form, bori_weight_kg: e.target.value })}
                  />
                </div>
                {modalMode === 'add' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium">Opening Stock</label>
                    <input type="number" step="0.01" className="mk-input" value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium">Average Rate (₹)</label>
                  <input type="number" step="0.01" className="mk-input" value={form.avg_rate} onChange={(e) => setForm({ ...form, avg_rate: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Low-Stock Threshold</label>
                  <input type="number" step="1" className="mk-input" value={form.min_stock_threshold} onChange={(e) => setForm({ ...form, min_stock_threshold: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Voice Aliases (comma separated)</label>
                <input className="mk-input" value={form.aliases} onChange={(e) => setForm({ ...form, aliases: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalMode(null)} className="mk-btn-secondary">Cancel</button>
                <button type="submit" className="mk-btn-primary">Save Commodity</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Lot / Gaadi Arrival Modal */}
      {modalMode === 'lot' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card w-full max-w-lg p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1B4332]">Record Gaadi / Lot Arrival</h3>
              <button onClick={() => setModalMode(null)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleLotSubmit} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Lot Number *</label>
                  <input required className="mk-input" value={lotForm.lot_number} onChange={(e) => setLotForm({ ...lotForm, lot_number: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Commodity *</label>
                  <select required className="mk-input" value={lotForm.commodity_id} onChange={(e) => setLotForm({ ...lotForm, commodity_id: e.target.value })}>
                    <option value="">Select commodity</option>
                    {commodities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Supplier / Kisan (optional)</label>
                  <select className="mk-input" value={lotForm.supplier_party_id} onChange={(e) => setLotForm({ ...lotForm, supplier_party_id: e.target.value })}>
                    <option value="">Direct Stock Arrival</option>
                    {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Vehicle / Gaadi No.</label>
                  <input className="mk-input" value={lotForm.vehicle_number} onChange={(e) => setLotForm({ ...lotForm, vehicle_number: e.target.value })} placeholder="e.g. UP-80-BT-4521" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Driver Name</label>
                  <input className="mk-input" value={lotForm.driver_name} onChange={(e) => setLotForm({ ...lotForm, driver_name: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Quantity *</label>
                  <input type="number" step="0.01" required className="mk-input" value={lotForm.quantity} onChange={(e) => setLotForm({ ...lotForm, quantity: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Unit</label>
                  <select className="mk-input" value={lotForm.unit} onChange={(e) => setLotForm({ ...lotForm, unit: e.target.value })}>
                    <option value="kg">kg</option>
                    <option value="quintal">quintal</option>
                    <option value="bori">bori</option>
                    <option value="ton">ton</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Rate (₹)</label>
                  <input type="number" step="0.01" className="mk-input" value={lotForm.rate} onChange={(e) => setLotForm({ ...lotForm, rate: e.target.value })} />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalMode(null)} className="mk-btn-secondary">Cancel</button>
                <button type="submit" className="mk-btn-primary">Save Lot Arrival</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Wastage / Moisture Cut Modal */}
      {modalMode === 'wastage' && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card w-full max-w-md p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1B4332]">Record Wastage / Moisture Cut — {selected.name}</h3>
              <button onClick={() => setModalMode(null)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <p className="mb-3 text-sm text-gray-600">Available Stock: <strong>{selected.stock_qty} {selected.base_unit}</strong></p>
            <form onSubmit={handleWastageSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Type</label>
                <select className="mk-input" value={wastageForm.movementType} onChange={(e) => setWastageForm({ ...wastageForm, movementType: e.target.value })}>
                  <option value="wastage">Spoilage / Wastage (खराब माल)</option>
                  <option value="moisture_cut">Moisture / Weight Shrinkage (सूख / घट)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Quantity Lost ({selected.base_unit}) *</label>
                <input type="number" step="0.01" required className="mk-input" value={wastageForm.qty} onChange={(e) => setWastageForm({ ...wastageForm, qty: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Lot Number (optional)</label>
                <select className="mk-input" value={wastageForm.lotNumber} onChange={(e) => setWastageForm({ ...wastageForm, lotNumber: e.target.value })}>
                  <option value="">General Stock</option>
                  {lots.filter((l) => l.commodity_id === selected.id && l.status === 'active').map((l) => (
                    <option key={l.id} value={l.lot_number}>{l.lot_number} ({l.remaining_qty} {l.base_unit})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Reason / Notes</label>
                <input className="mk-input" value={wastageForm.notes} onChange={(e) => setWastageForm({ ...wastageForm, notes: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalMode(null)} className="mk-btn-secondary">Cancel</button>
                <button type="submit" className="mk-btn-accent">Record Wastage</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {modalMode === 'adjust' && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card w-full max-w-md p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1B4332]">Update Stock — {selected.name}</h3>
              <button onClick={() => setModalMode(null)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <p className="mb-3 text-sm text-gray-600">Current Stock: <strong>{selected.stock_qty} {selected.base_unit}</strong></p>
            <form onSubmit={handleAdjustSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Quantity Change (+ to add, - to reduce in {selected.base_unit})</label>
                <input type="number" step="0.01" required className="mk-input" value={adjustForm.qtyChange} onChange={(e) => setAdjustForm({ ...adjustForm, qtyChange: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Notes</label>
                <input className="mk-input" value={adjustForm.notes} onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalMode(null)} className="mk-btn-secondary">Cancel</button>
                <button type="submit" className="mk-btn-primary">Update Stock</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Movements Modal */}
      {modalMode === 'movements' && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="mk-card w-full max-w-2xl p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1B4332]">Stock Movements — {selected.name}</h3>
              <button onClick={() => setModalMode(null)} className="p-1"><X className="h-5 w-5" /></button>
            </div>
            <div className="max-h-96 overflow-y-auto">
              {movements.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500">No stock movements recorded yet.</p>
              ) : (
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#E9F0EA] text-gray-600">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Change</th>
                      <th className="px-3 py-2">Before → After</th>
                      <th className="px-3 py-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 text-xs text-gray-500">{formatDateTime(m.created_at)}</td>
                        <td className="px-3 py-2 font-medium capitalize">{m.movement_type.replace('_', ' ')}</td>
                        <td className={`px-3 py-2 font-bold ${m.qty_change >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {m.qty_change >= 0 ? `+${m.qty_change}` : m.qty_change} {m.unit}
                        </td>
                        <td className="px-3 py-2">{m.stock_before} → {m.stock_after}</td>
                        <td className="px-3 py-2 text-xs text-gray-600">{m.receipt_number || m.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
