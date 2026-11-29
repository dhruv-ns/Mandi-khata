import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, MessageCircle, Printer, X } from 'lucide-react';
import { api } from '../services/api';
import { formatDateTime, formatINR } from '../utils/format';

export default function ReceiptModal({ transactionId, onClose }) {
  const [receipt, setReceipt] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [printWidth, setPrintWidth] = useState('80mm'); // '58mm' | '80mm' | 'a4'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!transactionId) return;
    setLoading(true);
    setError('');
    setQrDataUrl('');
    api
      .getReceipt(transactionId)
      .then(async (res) => {
        setReceipt(res.receipt);
        if (res.receipt?.upiUrl) {
          const url = await QRCode.toDataURL(res.receipt.upiUrl, { width: 140, margin: 1 });
          setQrDataUrl(url);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [transactionId]);

  if (!transactionId) return null;

  const handleCopy = async () => {
    if (!receipt?.whatsappText) return;
    await navigator.clipboard.writeText(receipt.whatsappText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const tx = receipt?.transaction;
  const biz = receipt?.business;

  const widthClass =
    printWidth === '58mm'
      ? 'max-w-[230px] mx-auto text-[11px]'
      : printWidth === '80mm'
        ? 'max-w-[320px] mx-auto text-xs'
        : 'w-full text-sm';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="mk-card flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#DCE4DC] bg-[#1B4332] px-5 py-3.5 text-white">
          <div>
            <h3 className="text-base font-semibold">{receipt?.docTitle || 'Transaction Receipt'}</h3>
            <p className="text-xs text-emerald-100">Thermal Print (58mm/80mm), UPI QR & WhatsApp</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 hover:bg-white/10" aria-label="Close receipt">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Print Size Selector */}
        <div className="flex items-center justify-between border-b border-[#E5ECE5] bg-[#FAF7F0] px-5 py-2 text-xs">
          <span className="font-medium text-gray-600">Layout:</span>
          <div className="flex gap-1.5">
            {['58mm', '80mm', 'a4'].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPrintWidth(w)}
                className={`rounded-md px-2.5 py-1 font-semibold uppercase ${
                  printWidth === w ? 'bg-[#1B4332] text-white' : 'bg-white border border-[#DCE4DC] text-gray-700'
                }`}
              >
                {w === 'a4' ? 'A4 Bijak' : `${w} Thermal`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading && <p className="py-8 text-center text-sm text-gray-500">Generating receipt...</p>}
          {error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

          {receipt && tx && (
            <div className="space-y-4">
              <div
                id="printable-receipt-area"
                className={`rounded-xl border border-dashed border-[#B5C6B5] bg-[#FAF7F0] p-4 ${widthClass}`}
              >
                <div className="border-b border-dashed border-[#C7D3C7] pb-2.5 text-center">
                  <div className="text-sm font-bold text-[#1B4332]">{biz?.name || 'Mandi Khata'}</div>
                  {biz?.mandi_name && <div className="text-[11px] text-gray-600">{biz.mandi_name}</div>}
                  {biz?.phone && <div className="text-[10px] text-gray-500">Ph: {biz.phone}</div>}
                  <div className="mt-1 inline-block rounded bg-[#E9F0EA] px-2 py-0.5 text-[10px] font-bold uppercase text-[#1B4332]">
                    {receipt.docTitle}
                  </div>
                  <div className="mt-1 font-mono text-[11px] font-semibold text-[#C86D3B]">{tx.receipt_number}</div>
                </div>

                <div className="mt-2.5 space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500">Date</span>
                    <span className="font-medium text-right">{formatDateTime(tx.transaction_date)}</span>
                  </div>
                  {tx.party_name && (
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Party</span>
                      <span className="font-semibold text-[#1F2937] text-right">{tx.party_name}</span>
                    </div>
                  )}
                  {tx.lot_number && (
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Lot / Gaadi</span>
                      <span className="font-medium text-right">
                        {tx.lot_number}
                        {tx.vehicle_number ? ` (${tx.vehicle_number})` : ''}
                      </span>
                    </div>
                  )}
                  {tx.commodity_name && (
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Item</span>
                      <span className="font-medium text-right">{tx.commodity_name}</span>
                    </div>
                  )}
                  {tx.quantity > 0 && (
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Qty & Rate</span>
                      <span className="font-medium text-right">
                        {tx.quantity} {tx.unit} × {formatINR(tx.rate)}/{tx.rate_unit}
                      </span>
                    </div>
                  )}

                  {(tx.total_charges > 0 || tx.peshgi_deducted > 0) && (
                    <div className="my-1.5 border-t border-dashed border-[#C7D3C7] pt-1.5 space-y-0.5 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Goods Value</span>
                        <span>{formatINR(tx.subtotal_amount)}</span>
                      </div>
                      {tx.arhat_amount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-500">Arhat ({tx.arhat_pct}%)</span>
                          <span>{formatINR(tx.arhat_amount)}</span>
                        </div>
                      )}
                      {tx.hamali_amount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-500">Hamali</span>
                          <span>{formatINR(tx.hamali_amount)}</span>
                        </div>
                      )}
                      {tx.tulai_amount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-500">Tulai</span>
                          <span>{formatINR(tx.tulai_amount)}</span>
                        </div>
                      )}
                      {tx.bardan_amount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-500">Bardan</span>
                          <span>{formatINR(tx.bardan_amount)}</span>
                        </div>
                      )}
                      {tx.apmc_cess_amount > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-500">APMC Cess ({tx.apmc_cess_pct}%)</span>
                          <span>{formatINR(tx.apmc_cess_amount)}</span>
                        </div>
                      )}
                      {tx.peshgi_deducted > 0 && (
                        <div className="flex justify-between text-rose-700">
                          <span>Peshgi Deducted</span>
                          <span>-{formatINR(tx.peshgi_deducted)}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="my-2 border-t border-dashed border-[#C7D3C7] pt-2 space-y-1">
                    <div className="flex justify-between font-bold text-[#1B4332]">
                      <span>Net Bill Total</span>
                      <span>{formatINR(tx.total_amount)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Paid</span>
                      <span>{formatINR(tx.paid_amount)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-[#C86D3B]">
                      <span>Bill Balance</span>
                      <span>{formatINR(tx.remaining_amount)}</span>
                    </div>
                    {tx.party_name && (
                      <div className="flex justify-between font-semibold text-[#1F2937]">
                        <span>Total Khata Bal</span>
                        <span>
                          {formatINR(Math.abs(tx.party_net_balance || 0))}{' '}
                          {(tx.party_net_balance || 0) >= 0 ? 'Dr' : 'Cr'}
                        </span>
                      </div>
                    )}
                    {tx.party_crates_balance !== 0 && tx.party_crates_balance !== undefined && (
                      <div className="flex justify-between text-gray-600">
                        <span>Crates Due</span>
                        <span>{tx.party_crates_balance} crates</span>
                      </div>
                    )}
                  </div>

                  {qrDataUrl && (
                    <div className="mt-2 border-t border-dashed border-[#C7D3C7] pt-2 text-center">
                      <img src={qrDataUrl} alt="UPI Payment QR" className="mx-auto h-28 w-28 rounded bg-white p-1 border border-[#DCE4DC]" />
                      <div className="mt-1 text-[10px] font-semibold text-[#1B4332]">Scan &amp; Pay via UPI</div>
                      <div className="text-[10px] text-gray-500">{biz?.upi_id}</div>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <a
                  href={receipt.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mk-btn-primary bg-[#1D7A46] hover:bg-[#166037]"
                >
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp
                  <ExternalLink className="h-3 w-3 opacity-80" />
                </a>
                <button type="button" onClick={() => window.print()} className="mk-btn-accent">
                  <Printer className="h-4 w-4" />
                  Print ({printWidth})
                </button>
                <button type="button" onClick={handleCopy} className="mk-btn-secondary">
                  {copied ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
