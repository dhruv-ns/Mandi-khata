const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || `Request failed (${res.status})`;
    const err = new Error(message);
    err.code = data?.error?.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  getDashboard: () => request('/dashboard'),
  parseCommand: (payload) => request('/assistant/parse', { method: 'POST', body: JSON.stringify(payload) }),
  confirmDraft: (payload) => request('/assistant/confirm', { method: 'POST', body: JSON.stringify(payload) }),
  cancelDraft: (payload) => request('/assistant/cancel', { method: 'POST', body: JSON.stringify(payload) }),
  undoConfirm: (payload) => request('/assistant/undo-confirm', { method: 'POST', body: JSON.stringify(payload) }),

  getCommodities: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/commodities${qs ? `?${qs}` : ''}`);
  },
  createCommodity: (body) => request('/commodities', { method: 'POST', body: JSON.stringify(body) }),
  updateCommodity: (id, body) => request(`/commodities/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteCommodity: (id) => request(`/commodities/${id}`, { method: 'DELETE' }),
  adjustStock: (id, body) => request(`/commodities/${id}/adjust-stock`, { method: 'POST', body: JSON.stringify(body) }),
  recordWastage: (id, body) => request(`/commodities/${id}/wastage`, { method: 'POST', body: JSON.stringify(body) }),
  getCommodityMovements: (id) => request(`/commodities/${id}/movements`),
  getLots: (params = {}) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
    const qs = new URLSearchParams(clean).toString();
    return request(`/commodities/lots${qs ? `?${qs}` : ''}`);
  },
  createLot: (body) => request('/commodities/lots', { method: 'POST', body: JSON.stringify(body) }),

  getParties: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/parties${qs ? `?${qs}` : ''}`);
  },
  getPartyAgeing: () => request('/parties/ageing'),
  createParty: (body) => request('/parties', { method: 'POST', body: JSON.stringify(body) }),
  updateParty: (id, body) => request(`/parties/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  getPartyLedger: (id) => request(`/parties/${id}/ledger`),
  getPartyContainers: (id) => request(`/parties/${id}/containers`),
  recordContainerMovement: (id, body) => request(`/parties/${id}/containers`, { method: 'POST', body: JSON.stringify(body) }),
  getPartyReminder: (id) => request(`/parties/${id}/reminder`),

  getTransactions: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/transactions${qs ? `?${qs}` : ''}`);
  },
  createTransaction: (body) => request('/transactions', { method: 'POST', body: JSON.stringify(body) }),
  getReceipt: (id) => request(`/transactions/${id}/receipt`),
  reverseTransaction: (id, body) => request(`/transactions/${id}/reverse`, { method: 'POST', body: JSON.stringify(body) }),

  getReports: (params = {}) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
    const qs = new URLSearchParams(clean).toString();
    return request(`/reports${qs ? `?${qs}` : ''}`);
  },

  getSettings: () => request('/settings'),
  updateSettings: (body) => request('/settings', { method: 'PUT', body: JSON.stringify(body) }),
  switchRole: (body) => request('/auth/switch-role', { method: 'POST', body: JSON.stringify(body) }),
  exportBackup: () => request('/backup/export'),
  getAuditLogs: (limit = 30) => request(`/audit-logs?limit=${limit}`),
};
