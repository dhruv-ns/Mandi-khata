export class AppError extends Error {
  constructor(statusCode, code, message, details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function formatINR(amount) {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function safeJsonParse(str, fallback = []) {
  if (Array.isArray(str) || (typeof str === 'object' && str !== null)) return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

