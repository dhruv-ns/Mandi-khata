import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Keyboard,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../services/api';
import { formatINR } from '../utils/format';

const REGIONAL_EXAMPLES = {
  hi: {
    label: 'Hindi / Hinglish',
    commands: [
      'Ramesh ko 60 kilo aloo diye, rate 25 rupaye kilo.',
      'Hariram ki patti 100 kilo tamatar 40 rupaye kilo.',
      'Ramesh ko 10 crate diye.',
      'Ramesh ne 5 crate wapas kiye.',
      'Haan, save kar do.',
      'Ramesh ka kitna balance hai?',
    ],
  },
  mr: {
    label: 'Marathi (मराठी)',
    commands: [
      'रमेशला ६० किलो बटाटे दिले, २५ रुपये किलो.',
      'Ramesh la 50 kilo kanda dile, 32 rupaye kilo.',
      'बटाटे किती शिल्लक आहेत?',
      'हो, सेव्ह करा.',
    ],
  },
  gu: {
    label: 'Gujarati (ગુજરાતી)',
    commands: [
      'રમેશને ૬૦ કિલો બટાકા આપ્યા, ૨૫ રૂપિયા કિલો.',
      'Ramesh ne 40 kilo dungri aapya, 35 rupiya kilo.',
      'રમેશનું ખાતું ખોલો.',
      'હા, સેવ કરો.',
    ],
  },
  pa: {
    label: 'Punjabi (ਪੰਜਾਬੀ)',
    commands: [
      'ਰਮੇਸ਼ ਨੂੰ ੬੦ ਕਿਲੋ ਆਲੂ ਦਿੱਤੇ, ੨੫ ਰੁਪਏ ਕਿਲੋ.',
      'Suresh ton 2 quintal kanak kharidiya, 2600 rupaye quintal.',
      'ਕਣਕ ਕਿੰਨੀ ਬਚੀ ਹੈ?',
      'ਹਾਂ, ਸੇਵ ਕਰੋ.',
    ],
  },
  ta: {
    label: 'Tamil (தமிழ்)',
    commands: [
      'ரமேஷுக்கு 60 கிலோ உருளைக்கிழங்கு கொடுத்தேன், 25 ரூபாய் கிலோ.',
      'Ramesh ku 40 kilo vengayam koduthen, 35 roobai kilo.',
      'ஆமாம், சேமி.',
    ],
  },
  te: {
    label: 'Telugu (తెలుగు)',
    commands: [
      'రమేష్ కు 60 కిలో బంగాళాదుంపలు ఇచ్చాను, 25 రూపాయలు కిలో.',
      'Ramesh ku 40 kilo ullipaya icchanu, 35 roopayalu kilo.',
      'అవును, సేవ్ చేయండి.',
    ],
  },
  bn: {
    label: 'Bengali (বাংলা)',
    commands: [
      'রমেশকে ৬০ কেজি আলু দিলাম, ২৫ টাকা কেজি.',
      'Ramesh ke 40 kg peyaj dilam, 35 taka kilo.',
      'হ্যাঁ, সেভ করুন.',
    ],
  },
};

export default function VoiceAssistantPage({
  voice,
  prefillCommand,
  onClearPrefill,
  onOpenReceipt,
  settings,
}) {
  const chatEndRef = useRef(null);
  const [editingDraft, setEditingDraft] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [applyChargesOverride, setApplyChargesOverride] = useState(false);
  const [selectedLang, setSelectedLang] = useState(settings?.preferred_language || 'hi');
  const [parties, setParties] = useState([]);
  const [commodities, setCommodities] = useState([]);

  useEffect(() => {
    Promise.all([api.getParties(), api.getCommodities()])
      .then(([pRes, cRes]) => {
        setParties(pRes.parties || []);
        setCommodities(cRes.commodities || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (voice.pendingDraft?.parsed) {
      setEditingDraft(false);
      setApplyChargesOverride(Boolean(voice.pendingDraft.parsed.applyMandiCharges));
      setEditForm({
        partyId: voice.pendingDraft.parsed.partyId || '',
        commodityId: voice.pendingDraft.parsed.commodityId || '',
        containerType: voice.pendingDraft.parsed.containerType || 'crate',
        direction: voice.pendingDraft.parsed.direction || 'issued',
        quantity: voice.pendingDraft.parsed.quantity || '',
        unit: voice.pendingDraft.parsed.unit || 'kg',
        rate: voice.pendingDraft.parsed.rate ?? '',
        paidAmount: voice.pendingDraft.parsed.paidAmount ?? 0,
        lotNumber: voice.pendingDraft.parsed.lotNumber || '',
        vehicleNumber: voice.pendingDraft.parsed.vehicleNumber || '',
        peshgiDeducted: voice.pendingDraft.parsed.peshgiDeducted ?? 0,
      });
    }
  }, [voice.pendingDraft]);

  useEffect(() => {
    if (prefillCommand) {
      voice.setPrefillText(prefillCommand);
      onClearPrefill?.();
    }
  }, [prefillCommand, onClearPrefill]);

  useEffect(() => {
    if (voice.handsFreeAutoSend) {
      voice.focusInput();
    }
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [voice.messages, voice.pendingDraft, voice.pendingUndo]);

  const wisprShortcut = settings?.wispr_example_shortcut || 'Ctrl + Win';
  const mic = voice.browserMic;

  const handleConfirmClick = () => {
    const isContainer = voice.pendingDraft?.parsed?.intent === 'container_movement';
    const overrides = editingDraft
      ? isContainer
        ? {
            partyId: editForm.partyId ? Number(editForm.partyId) : null,
            containerType: editForm.containerType,
            direction: editForm.direction,
            quantity: Number(editForm.quantity),
          }
        : {
            partyId: editForm.partyId ? Number(editForm.partyId) : null,
            commodityId: editForm.commodityId ? Number(editForm.commodityId) : null,
            quantity: Number(editForm.quantity),
            unit: editForm.unit,
            rate: Number(editForm.rate),
            paidAmount: Number(editForm.paidAmount || 0),
            applyMandiCharges: applyChargesOverride,
            lotNumber: editForm.lotNumber || '',
            vehicleNumber: editForm.vehicleNumber || '',
            peshgiDeducted: Number(editForm.peshgiDeducted || 0),
          }
      : { applyMandiCharges: applyChargesOverride };
    voice.confirmDraft(overrides);
    setEditingDraft(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1B4332]">Hands-Free Voice Assistant</h1>
          <p className="text-sm text-gray-600">
            Speak via <strong>Built-in Browser Mic</strong> or <strong>Wispr Flow</strong> in 7+ Indian languages — zero mouse clicks required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => voice.setHandsFreeAutoSend((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold min-h-[40px] ${
              voice.handsFreeAutoSend
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-gray-300 bg-white text-gray-700'
            }`}
          >
            <Zap className="h-4 w-4" />
            Auto-Send: {voice.handsFreeAutoSend ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !voice.ttsEnabled;
              voice.setTtsEnabled(next);
              if (!next) voice.stopSpeech();
            }}
            disabled={!voice.ttsSupported}
            className="mk-btn-secondary text-xs min-h-[40px]"
          >
            {voice.ttsEnabled && voice.ttsSupported ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {voice.ttsSupported ? (voice.ttsEnabled ? 'Read Aloud: ON' : 'Read Aloud: OFF') : 'TTS Unavailable'}
          </button>
        </div>
      </div>

      {/* Dual Voice Banner: Built-in Mic + Wispr Flow */}
      <div className="mk-card border-[#B5D1BD] bg-[#E9F0EA]/70 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-[#1B4332] p-2.5 text-white shrink-0">
              {mic?.supported ? <Mic className="h-5 w-5" /> : <Keyboard className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#1B4332]">
                {mic?.supported ? 'Built-in Mic & Wispr Flow Ready' : 'Wispr Flow & Manual Text Ready'}
              </h2>
              <p className="mt-0.5 text-xs text-gray-700">
                Press your Wispr Flow shortcut (e.g.{' '}
                <kbd className="rounded border border-gray-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  {wisprShortcut}
                </kbd>
                ) or tap <strong>Speak (Mic)</strong> below. Say <strong>&ldquo;Haan save karo&rdquo;</strong> to confirm hands-free.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {mic?.supported ? (
              <button
                type="button"
                onClick={() => (mic.listening ? mic.stop() : mic.start())}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white min-h-[44px] ${
                  mic.listening ? 'bg-rose-600 animate-pulse' : 'bg-[#C86D3B] hover:bg-[#B35B2B]'
                }`}
              >
                {mic.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {mic.listening ? 'Listening... Stop' : 'Speak (Built-in Mic)'}
              </button>
            ) : (
              <span className="rounded-lg bg-white/80 px-3 py-2 text-xs text-gray-600 border border-[#DCE4DC]">
                Browser Mic unavailable — use Wispr Flow or type
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                voice.setInputSource('voice');
                voice.focusInput();
              }}
              className="mk-btn-secondary text-xs"
            >
              Focus Box
            </button>
          </div>
        </div>
      </div>

      {voice.banner && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
            voice.banner.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : voice.banner.type === 'error'
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-[#DCE4DC] bg-[#E9F0EA] text-[#1B4332]'
          }`}
        >
          <div className="flex items-center gap-2">
            {voice.banner.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-700" />
            ) : (
              <AlertCircle className="h-5 w-5 text-[#C86D3B]" />
            )}
            <span>{voice.banner.text}</span>
          </div>
          {voice.lastSavedTx && voice.banner.type === 'success' && (
            <button
              type="button"
              onClick={() => onOpenReceipt(voice.lastSavedTx.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D7A46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166037]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp / Print Receipt
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Conversation History */}
          <div className="mk-card flex h-[320px] flex-col overflow-hidden">
            <div className="border-b border-[#E5ECE5] bg-[#FAF7F0] px-4 py-2.5 text-xs font-semibold text-[#1B4332]">
              Conversation &amp; Audit Preview
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {voice.messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                      m.role === 'user'
                        ? 'bg-[#1B4332] text-white'
                        : m.isWarning
                          ? 'border border-amber-300 bg-amber-50 text-amber-950'
                          : 'border border-[#DCE4DC] bg-[#FAF7F0] text-[#1F2937]'
                    }`}
                  >
                    {m.badge && (
                      <div className="mb-1 inline-block rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1B4332]">
                        {m.badge}
                      </div>
                    )}
                    <p className="leading-relaxed">{m.text}</p>
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
          </div>

          {/* Pending Transaction Confirmation Card */}
          {voice.pendingDraft && (
            <div className="mk-card border-2 border-[#1B4332] bg-white p-5 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECE5] pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-[#C86D3B]" />
                  <div>
                    <h3 className="text-base font-bold text-[#1B4332]">Voice Confirmation Ready</h3>
                    <p className="text-xs text-gray-500">
                      Say <strong>&ldquo;Haan save karo&rdquo;</strong> to save,{' '}
                      <strong>&ldquo;Nahi, 60 kilo nahi, 50 kilo&rdquo;</strong> to correct, or <strong>&ldquo;Cancel&rdquo;</strong>.
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold uppercase text-amber-900">
                  {voice.pendingDraft.parsed.intent.replace('_', ' ')}
                </span>
              </div>

              {!editingDraft ? (
                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    {voice.pendingDraft.parsed.party && (
                      <div className="rounded-lg bg-[#FAF7F0] p-3">
                        <div className="text-xs text-gray-500">Party</div>
                        <div className="font-semibold text-[#1F2937]">{voice.pendingDraft.parsed.party}</div>
                      </div>
                    )}
                    {voice.pendingDraft.parsed.commodity && (
                      <div className="rounded-lg bg-[#FAF7F0] p-3">
                        <div className="text-xs text-gray-500">Commodity</div>
                        <div className="font-semibold text-[#1F2937]">{voice.pendingDraft.parsed.commodity}</div>
                      </div>
                    )}
                    {voice.pendingDraft.parsed.intent === 'container_movement' && (
                      <div className="rounded-lg bg-[#E9F0EA] p-3">
                        <div className="text-xs text-[#1B4332]">Container</div>
                        <div className="font-bold text-[#1B4332] capitalize">
                          {voice.pendingDraft.parsed.quantity} {voice.pendingDraft.parsed.containerType} ({voice.pendingDraft.parsed.direction})
                        </div>
                      </div>
                    )}
                    {voice.pendingDraft.parsed.quantity > 0 && voice.pendingDraft.parsed.intent !== 'container_movement' && (
                      <div className="rounded-lg bg-[#FAF7F0] p-3">
                        <div className="text-xs text-gray-500">Quantity</div>
                        <div className="font-semibold text-[#1F2937]">
                          {voice.pendingDraft.parsed.quantity} {voice.pendingDraft.parsed.unit}
                        </div>
                      </div>
                    )}
                    {voice.pendingDraft.parsed.rate > 0 && (
                      <div className="rounded-lg bg-[#FAF7F0] p-3">
                        <div className="text-xs text-gray-500">Rate</div>
                        <div className="font-semibold text-[#1F2937]">
                          {formatINR(voice.pendingDraft.parsed.rate)} / {voice.pendingDraft.parsed.rateUnit}
                        </div>
                      </div>
                    )}
                    {voice.pendingDraft.parsed.intent !== 'container_movement' && (
                      <div className="rounded-lg bg-[#E9F0EA] p-3">
                        <div className="text-xs text-[#1B4332]">
                          {voice.pendingDraft.parsed.intent === 'farmer_patti' ? 'Gross Patti Value' : 'Goods Total'}
                        </div>
                        <div className="text-lg font-bold text-[#1B4332]">{formatINR(voice.pendingDraft.parsed.totalAmount)}</div>
                      </div>
                    )}
                  </div>

                  {['sale', 'purchase', 'farmer_patti'].includes(voice.pendingDraft.parsed.intent) && (
                    <label className="flex items-center gap-2 rounded-lg border border-[#DCE4DC] bg-[#FAF7F0] px-3 py-2 text-xs font-medium text-[#1B4332] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyChargesOverride}
                        onChange={(e) => setApplyChargesOverride(e.target.checked)}
                        className="h-4 w-4 accent-[#1B4332]"
                      />
                      <span>
                        Apply Mandi Charges (Arhat {settings?.default_arhat_pct || 2}%, Hamali, Tulai, APMC Cess {settings?.default_apmc_cess_pct || 1}%)
                      </span>
                    </label>
                  )}
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {voice.pendingDraft.parsed.intent !== 'stock_received' && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">Party</label>
                      <select
                        className="mk-input"
                        value={editForm.partyId}
                        onChange={(e) => setEditForm((f) => ({ ...f, partyId: e.target.value }))}
                      >
                        <option value="">Select party</option>
                        {parties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {voice.pendingDraft.parsed.commodityId && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">Commodity</label>
                        <select
                          className="mk-input"
                          value={editForm.commodityId}
                          onChange={(e) => setEditForm((f) => ({ ...f, commodityId: e.target.value }))}
                        >
                          {commodities.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">Quantity</label>
                        <input
                          type="number"
                          step="0.01"
                          className="mk-input"
                          value={editForm.quantity}
                          onChange={(e) => setEditForm((f) => ({ ...f, quantity: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">Unit</label>
                        <select
                          className="mk-input"
                          value={editForm.unit}
                          onChange={(e) => setEditForm((f) => ({ ...f, unit: e.target.value }))}
                        >
                          <option value="kg">kg</option>
                          <option value="gram">gram</option>
                          <option value="quintal">quintal</option>
                          <option value="ton">ton</option>
                          <option value="bori">bori</option>
                          <option value="piece">piece</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">Rate (₹)</label>
                        <input
                          type="number"
                          step="0.01"
                          className="mk-input"
                          value={editForm.rate}
                          onChange={(e) => setEditForm((f) => ({ ...f, rate: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">Lot / Gaadi No.</label>
                        <input
                          className="mk-input"
                          value={editForm.vehicleNumber}
                          onChange={(e) => setEditForm((f) => ({ ...f, vehicleNumber: e.target.value }))}
                          placeholder="e.g. UP-80-BT-4521"
                        />
                      </div>
                    </>
                  )}
                  {voice.pendingDraft.parsed.intent === 'container_movement' && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">Container Type</label>
                        <select
                          className="mk-input"
                          value={editForm.containerType}
                          onChange={(e) => setEditForm((f) => ({ ...f, containerType: e.target.value }))}
                        >
                          <option value="crate">Plastic Crate</option>
                          <option value="bori">Empty Bori</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">Direction</label>
                        <select
                          className="mk-input"
                          value={editForm.direction}
                          onChange={(e) => setEditForm((f) => ({ ...f, direction: e.target.value }))}
                        >
                          <option value="issued">Issued (Diya)</option>
                          <option value="returned">Returned (Wapas)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-600">Quantity</label>
                        <input
                          type="number"
                          min="1"
                          className="mk-input"
                          value={editForm.quantity}
                          onChange={(e) => setEditForm((f) => ({ ...f, quantity: e.target.value }))}
                        />
                      </div>
                    </>
                  )}
                  {voice.pendingDraft.parsed.intent !== 'container_movement' && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-600">Paid Amount (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="mk-input"
                        value={editForm.paidAmount}
                        onChange={(e) => setEditForm((f) => ({ ...f, paidAmount: e.target.value }))}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button type="button" onClick={handleConfirmClick} disabled={voice.submitting} className="mk-btn-primary">
                  <CheckCircle2 className="h-4 w-4" />
                  Confirm &amp; Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingDraft((v) => !v)}
                  disabled={voice.submitting}
                  className="mk-btn-secondary"
                >
                  <Edit3 className="h-4 w-4" />
                  {editingDraft ? 'View Summary' : 'Correct Details'}
                </button>
                <button
                  type="button"
                  onClick={voice.cancelDraft}
                  disabled={voice.submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 min-h-[44px]"
                >
                  <XCircle className="h-4 w-4" />
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Pending Undo Confirmation Card */}
          {voice.pendingUndo && (
            <div className="mk-card border-2 border-[#C86D3B] bg-[#FDF3ED] p-5">
              <div className="flex items-start gap-3">
                <RotateCcw className="h-5 w-5 text-[#C86D3B] mt-0.5 shrink-0" />
                <div className="flex-1">
                  <h3 className="text-base font-bold text-[#1F2937]">Confirm Transaction Reversal (Undo)</h3>
                  <p className="mt-1 text-sm text-gray-700">
                    Receipt <strong>{voice.pendingUndo.targetTransaction.receipt_number}</strong> —{' '}
                    {voice.pendingUndo.targetTransaction.type.replace('_', ' ').toUpperCase()}{' '}
                    {voice.pendingUndo.targetTransaction.party_name ? `with ${voice.pendingUndo.targetTransaction.party_name}` : ''}{' '}
                    ({formatINR(voice.pendingUndo.targetTransaction.total_amount)}). Say{' '}
                    <strong>&ldquo;Haan reverse karo&rdquo;</strong> to confirm or <strong>&ldquo;Cancel&rdquo;</strong>.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <button type="button" onClick={voice.confirmUndo} disabled={voice.submitting} className="mk-btn-accent">
                      Confirm Reversal
                    </button>
                    <button type="button" onClick={voice.dismissUndo} className="mk-btn-secondary">
                      Keep Transaction
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Primary Focused Command Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              voice.submitCommand();
            }}
            className="mk-card p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="mandi-command-input" className="text-xs font-semibold uppercase tracking-wide text-[#1B4332]">
                Transaction Command / Dictation Box
              </label>
              <div className="flex items-center gap-2">
                {voice.autoSendPending && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    Auto-sending...
                  </span>
                )}
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => voice.setInputSource('voice')}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      voice.inputSource === 'voice' ? 'bg-[#1B4332] text-white' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    Voice / Wispr
                  </button>
                  <button
                    type="button"
                    onClick={() => voice.setInputSource('text')}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      voice.inputSource === 'text' ? 'bg-[#1B4332] text-white' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    Manual Text
                  </button>
                </div>
              </div>
            </div>

            <textarea
              id="mandi-command-input"
              ref={(el) => {
                voice.activeInputRef.current = el;
              }}
              rows={3}
              value={voice.commandText}
              onChange={(e) => voice.handleCommandTextChange(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData?.getData('text');
                if (pasted) {
                  setTimeout(() => voice.handleCommandTextChange(e.target.value, { forceImmediateBurst: true }), 0);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  voice.submitCommand();
                }
              }}
              placeholder="Press your Wispr Flow shortcut to speak. Your transcribed words will appear here."
              className="w-full rounded-xl border-2 border-[#B5D1BD] bg-[#FAF7F0] p-3.5 text-base text-[#1F2937] placeholder:text-gray-400 focus:border-[#1B4332] focus:bg-white focus:outline-none"
            />

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-gray-500">
                Supports Arhat charges, Kisan Patti, Crates/Bori ledger, &amp; 7+ Indian regional languages.
              </p>
              <button
                type="submit"
                disabled={voice.submitting || !voice.commandText.trim()}
                className="mk-btn-primary sm:min-w-[160px]"
              >
                <Send className="h-4 w-4" />
                {voice.submitting ? 'Processing...' : 'Send Command'}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column */}
        <div className="space-y-4">
          <div className="mk-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1B4332]">Regional Language Examples</h3>
              <span className="rounded-full bg-[#E9F0EA] px-2 py-0.5 text-[10px] font-bold text-[#1B4332]">
                7+ Languages
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {Object.entries(REGIONAL_EXAMPLES).map(([code, info]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedLang(code)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                    selectedLang === code
                      ? 'bg-[#1B4332] text-white'
                      : 'bg-[#E9F0EA] text-[#1B4332] hover:bg-[#D8E7DC]'
                  }`}
                >
                  {info.label.split(' ')[0]}
                </button>
              ))}
            </div>
            <div className="mt-3 space-y-2">
              {(REGIONAL_EXAMPLES[selectedLang]?.commands || REGIONAL_EXAMPLES.hi.commands).map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => voice.setPrefillText(cmd)}
                  className="w-full rounded-lg border border-[#DCE4DC] bg-[#FAF7F0] px-3 py-2 text-left text-xs font-medium text-[#1F2937] transition-colors hover:border-[#1B4332] hover:bg-[#E9F0EA]"
                >
                  &ldquo;{cmd}&rdquo;
                </button>
              ))}
            </div>
          </div>

          <div className="mk-card p-5 text-xs text-gray-600 space-y-2">
            <h3 className="text-sm font-bold text-[#1B4332]">Real Mandi Commands</h3>
            <p>
              <strong>Kisan Patti:</strong> &ldquo;Hariram ki patti 100 kilo tamatar 40 rupaye kilo&rdquo;
            </p>
            <p>
              <strong>Crates / Boris:</strong> &ldquo;Ramesh ko 10 crate diye&rdquo; / &ldquo;Ramesh ne 5 crate wapas kiye&rdquo;
            </p>
            <p>
              <strong>Mandi Charges:</strong> &ldquo;Ramesh ko 50 kilo aloo diye 25 rupaye kilo 2% arhat&rdquo;
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
