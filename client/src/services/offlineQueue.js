const QUEUE_KEY = 'mandi_khata_offline_queue_v1';
const CACHE_PREFIX = 'mandi_khata_cache_v1_';

export function readOfflineQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineTransaction(payload) {
  const queue = readOfflineQueue();
  const item = {
    queueId: `off-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    idempotencyKey: payload.idempotencyKey || `offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    payload: { ...payload, source: 'offline_sync' },
  };
  queue.push(item);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  return item;
}

export function removeFromOfflineQueue(queueId) {
  const queue = readOfflineQueue().filter((item) => item.queueId !== queueId);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  return queue;
}

export function saveOfflineSnapshot(key, value) {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function readOfflineSnapshot(key, fallback = null) {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

