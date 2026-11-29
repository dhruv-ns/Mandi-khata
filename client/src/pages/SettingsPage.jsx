import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Lock, Save, Shield, ShieldCheck, Unlock } from 'lucide-react';
import { api } from '../services/api';
import { formatDateTime } from '../utils/format';

export default function SettingsPage({ operatorRole = 'owner', onRoleChanged, onSettingsUpdated }) {
  const [business, setBusiness] = useState({
    name: '',
    owner_name: '',
    mandi_name: '',
    phone: '',
    gst_number: '',
    address: '',
    upi_id: '',
    upi_name: '',
  });
  const [settings, setSettings] = useState({
    allow_negative_stock: 'false',
    tts_enabled: 'true',
    preferred_language: 'hi',
    wispr_example_shortcut: 'Ctrl + Win',
    enable_mandi_charges_by_default: 'false',
    default_arhat_pct: '2',
    default_hamali_per_bori: '10',
    default_tulai_fee: '20',
    default_bardan_fee: '0',
    default_apmc_cess_pct: '1',
  });
  const [supportedLanguages, setSupportedLanguages] = useState([]);
  const [ownerPinInput, setOwnerPinInput] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getSettings(), api.getAuditLogs(20)])
      .then(([sRes, aRes]) => {
        if (sRes.business) setBusiness(sRes.business);
        if (sRes.settings) setSettings((prev) => ({ ...prev, ...sRes.settings }));
        if (sRes.supportedLanguages) setSupportedLanguages(sRes.supportedLanguages);
        setAuditLogs(aRes.logs || []);
      })
      .catch((err) => setError(err.message));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setError('');
    try {
      const res = await api.updateSettings({ business, settings });
      setSavedMsg('Settings saved successfully.');
      onSettingsUpdated?.(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchRole = async (targetRole) => {
    setError('');
    setSavedMsg('');
    try {
      const res = await api.switchRole({ targetRole, pin: ownerPinInput });
      setOwnerPinInput('');
      setSavedMsg(`Switched operator mode to ${res.operatorRole.toUpperCase()}.`);
      onRoleChanged?.(res.operatorRole);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExportBackup = async () => {
    setError('');
    try {
      const data = await api.exportBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mandi-khata-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1B4332]">Settings, Mandi Charges &amp; Munim Access</h1>
        <p className="text-sm text-gray-600">
          Configure business UPI QR, Arhat/Hamali/APMC defaults, Owner/Munim permissions, and backups.
        </p>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedMsg}</span>
        </div>
      )}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {/* Munim / Owner Access Control Card */}
      <div className="mk-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className={`rounded-xl p-2.5 ${operatorRole === 'owner' ? 'bg-[#1B4332] text-white' : 'bg-amber-100 text-amber-900'}`}>
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1B4332]">
                Active Operator Mode: <span className="uppercase">{operatorRole}</span>
              </h2>
              <p className="text-xs text-gray-600">
                <strong>Munim Mode</strong> allows billing, voice entries, stock updates &amp; receipts — while hiding total P&amp;L profits and blocking deletions/reversals.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {operatorRole === 'owner' ? (
              <>
                <button type="button" onClick={() => handleSwitchRole('munim')} className="mk-btn-accent text-xs">
                  <Lock className="h-4 w-4" />
                  Switch to Munim Mode
                </button>
                <button type="button" onClick={handleExportBackup} className="mk-btn-secondary text-xs">
                  <Download className="h-4 w-4" />
                  Export JSON Backup
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={ownerPinInput}
                  onChange={(e) => setOwnerPinInput(e.target.value)}
                  placeholder="Owner PIN (demo: 0000)"
                  className="mk-input w-44 text-xs"
                />
                <button type="button" onClick={() => handleSwitchRole('owner')} className="mk-btn-primary text-xs">
                  <Unlock className="h-4 w-4" />
                  Unlock Owner
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="mk-card p-5 space-y-4">
          <h2 className="text-base font-bold text-[#1B4332]">Business Profile &amp; UPI QR Details</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Business / Firm Name *</label>
              <input required className="mk-input" value={business.name || ''} onChange={(e) => setBusiness({ ...business, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Owner / Trader Name</label>
              <input className="mk-input" value={business.owner_name || ''} onChange={(e) => setBusiness({ ...business, owner_name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Mandi Name</label>
              <input className="mk-input" value={business.mandi_name || ''} onChange={(e) => setBusiness({ ...business, mandi_name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Phone</label>
              <input className="mk-input" value={business.phone || ''} onChange={(e) => setBusiness({ ...business, phone: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">GST / APMC License No.</label>
              <input className="mk-input" value={business.gst_number || ''} onChange={(e) => setBusiness({ ...business, gst_number: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">UPI ID (for Receipt QR)</label>
              <input className="mk-input" value={business.upi_id || ''} onChange={(e) => setBusiness({ ...business, upi_id: e.target.value })} placeholder="vikram.mandi@okicici" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">UPI Payee Name</label>
              <input className="mk-input" value={business.upi_name || ''} onChange={(e) => setBusiness({ ...business, upi_name: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Shop Address</label>
              <input className="mk-input" value={business.address || ''} onChange={(e) => setBusiness({ ...business, address: e.target.value })} />
            </div>
          </div>

          <h3 className="pt-2 text-sm font-bold text-[#1B4332]">Default Arhat &amp; Mandi Charges</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium">Arhat (%)</label>
              <input type="number" step="0.1" className="mk-input" value={settings.default_arhat_pct || '2'} onChange={(e) => setSettings({ ...settings, default_arhat_pct: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium">Hamali (₹/bori)</label>
              <input type="number" step="1" className="mk-input" value={settings.default_hamali_per_bori || '10'} onChange={(e) => setSettings({ ...settings, default_hamali_per_bori: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium">Tulai (₹)</label>
              <input type="number" step="1" className="mk-input" value={settings.default_tulai_fee || '20'} onChange={(e) => setSettings({ ...settings, default_tulai_fee: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium">Bardan (₹)</label>
              <input type="number" step="1" className="mk-input" value={settings.default_bardan_fee || '0'} onChange={(e) => setSettings({ ...settings, default_bardan_fee: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium">APMC Cess (%)</label>
              <input type="number" step="0.1" className="mk-input" value={settings.default_apmc_cess_pct || '1'} onChange={(e) => setSettings({ ...settings, default_apmc_cess_pct: e.target.value })} />
            </div>
          </div>
        </div>

        <div className="mk-card p-5 space-y-4">
          <h2 className="text-base font-bold text-[#1B4332]">Operational &amp; Voice Preferences</h2>

          <div className="rounded-xl border border-[#DCE4DC] bg-[#FAF7F0] p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allow_negative_stock === 'true'}
                onChange={(e) => setSettings({ ...settings, allow_negative_stock: e.target.checked ? 'true' : 'false' })}
                className="mt-1 h-4 w-4 accent-[#1B4332]"
              />
              <div>
                <div className="text-sm font-semibold text-[#1F2937]">Allow Negative Stock Sales</div>
                <div className="text-xs text-gray-500">Recommended OFF. Prevents selling more stock than available.</div>
              </div>
            </label>
          </div>

          <div className="rounded-xl border border-[#DCE4DC] bg-[#FAF7F0] p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enable_mandi_charges_by_default === 'true'}
                onChange={(e) => setSettings({ ...settings, enable_mandi_charges_by_default: e.target.checked ? 'true' : 'false' })}
                className="mt-1 h-4 w-4 accent-[#1B4332]"
              />
              <div>
                <div className="text-sm font-semibold text-[#1F2937]">Auto-Apply Mandi Charges on Every Sale/Purchase</div>
                <div className="text-xs text-gray-500">When ON, Arhat, Hamali, Tulai &amp; APMC Cess apply automatically to every bill.</div>
              </div>
            </label>
          </div>

          <div className="rounded-xl border border-[#DCE4DC] bg-[#FAF7F0] p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.tts_enabled === 'true'}
                onChange={(e) => setSettings({ ...settings, tts_enabled: e.target.checked ? 'true' : 'false' })}
                className="mt-1 h-4 w-4 accent-[#1B4332]"
              />
              <div>
                <div className="text-sm font-semibold text-[#1F2937]">Enable Spoken Read-Back (SpeechSynthesis)</div>
                <div className="text-xs text-gray-500">Reads confirmation summaries and query answers aloud.</div>
              </div>
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Preferred Regional Language (All 7+ Languages Always Active)</label>
            <select
              className="mk-input"
              value={settings.preferred_language || 'hi'}
              onChange={(e) => setSettings({ ...settings, preferred_language: e.target.value })}
            >
              {(supportedLanguages.length > 0
                ? supportedLanguages
                : [
                    { code: 'hi', name: 'Hindi / Hinglish', native: 'हिन्दी / Hinglish' },
                    { code: 'mr', name: 'Marathi', native: 'मराठी' },
                    { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી' },
                    { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
                    { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
                    { code: 'te', name: 'Telugu', native: 'తెలుగు' },
                    { code: 'bn', name: 'Bengali', native: 'বাংলা' },
                    { code: 'en', name: 'English', native: 'English' },
                  ]
              ).map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.native})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Displayed Wispr Flow Shortcut Hint</label>
            <input
              className="mk-input"
              value={settings.wispr_example_shortcut || ''}
              onChange={(e) => setSettings({ ...settings, wispr_example_shortcut: e.target.value })}
            />
          </div>

          <div className="pt-2">
            <button type="submit" disabled={saving || operatorRole !== 'owner'} className="mk-btn-primary">
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : operatorRole !== 'owner' ? 'Owner Mode Required' : 'Save Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* Audit Trail */}
      <div className="mk-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[#E5ECE5] px-5 py-3.5">
          <ShieldCheck className="h-5 w-5 text-[#1B4332]" />
          <h3 className="text-base font-semibold text-[#1B4332]">Recent Audit Trail</h3>
        </div>
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#E9F0EA]/70 text-xs uppercase text-gray-600">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE]">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 text-xs text-gray-500">{formatDateTime(log.created_at)}</td>
                  <td className="px-4 py-2.5 text-xs font-semibold uppercase text-gray-600">{log.actor}</td>
                  <td className="px-4 py-2.5 font-semibold uppercase text-[#1B4332]">{log.action}</td>
                  <td className="px-4 py-2.5 text-gray-700">{log.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
