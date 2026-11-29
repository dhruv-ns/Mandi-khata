export function formatINR(amount) {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDateTime(value) {
  if (!value) return '-';
  const normalized = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function downloadCsv(filename, headers, rows) {
  const escape = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const TX_TYPE_META = {
  sale: { label: 'Sale', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  purchase: { label: 'Purchase', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  farmer_patti: { label: 'Kisan Patti', badge: 'bg-purple-100 text-purple-800 border-purple-200' },
  payment_received: { label: 'Payment In', badge: 'bg-teal-100 text-teal-800 border-teal-200' },
  payment_made: { label: 'Payment Out', badge: 'bg-orange-100 text-orange-800 border-orange-200' },
  stock_received: { label: 'Stock In', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  reversal: { label: 'Reversal', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
};
