export const UNIT_SYNONYMS = {
  kg: [
    'kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'k.g', 'k.g.', 'keji',
    'किलो', 'किग्रा', 'किलोग्राम', 'केजी',
    'કિલો', 'કિલોગ્રામ',
    'ਕਿਲੋ', 'ਕਿਲੋਗ੍ਰਾਮ',
    'கிலோ', 'கிலோகிராம்',
    'కిలో', 'కేజీ', 'కిలోగ్రామ్',
    'কেজি', 'কিলো', 'কিলোগ্রাম',
  ],
  gram: [
    'g', 'gm', 'gms', 'gram', 'grams', 'grm',
    'ग्राम', 'ग्रॅम', 'ગ્રામ', 'ਗ੍ਰਾਮ', 'கிராம்', 'గ్రాము', 'గ్రాములు', 'গ্রাম',
  ],
  quintal: [
    'quintal', 'quintals', 'kwintal', 'qtl', 'q',
    'क्विंटल', 'ક્વિન્ટલ', 'ਕੁਇੰਟਲ', 'குவிண்டால்', 'క్వింటాల్', 'কুইন্টাল',
  ],
  ton: [
    'ton', 'tons', 'tonne', 'tonnes', 'tan',
    'टन', 'ટન', 'ਟਨ', 'டன்', 'టన్ను', 'টন',
  ],
  bori: [
    'bori', 'boris', 'bora', 'boras', 'bag', 'bags', 'katta', 'katte',
    'pote', 'poti', 'goni', 'mootai', 'basta', 'bosta',
    'बोरी', 'बोरा', 'कट्टा', 'पोते', 'गोणी',
    'બોરી', 'ગુણી',
    'ਬੋਰੀ', 'ਗੱਟਾ',
    'மூட்டை',
    'బస్తా',
    'বস্তা',
  ],
  piece: [
    'piece', 'pieces', 'pc', 'pcs', 'nag', 'peti', 'crate', 'crates', 'ennam',
    'पीस', 'नग', 'पेटी',
    'નંગ', 'પેટી',
    'ਨਗ', 'ਪੇਟੀ',
    'பெட்டி',
    'పెట్టె',
    'টি', 'পেটি',
  ],
};

const SYNONYM_TO_CANONICAL = new Map();
for (const [canonical, synonyms] of Object.entries(UNIT_SYNONYMS)) {
  for (const syn of synonyms) {
    SYNONYM_TO_CANONICAL.set(syn.toLowerCase(), canonical);
  }
}

export function normalizeUnit(rawUnit) {
  if (!rawUnit) return null;
  const key = String(rawUnit).trim().toLowerCase().replace(/\.$/, '');
  return SYNONYM_TO_CANONICAL.get(key) || null;
}

export function getAllUnitWordsPattern() {
  const all = Object.values(UNIT_SYNONYMS)
    .flat()
    .sort((a, b) => b.length - a.length)
    .map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return all.join('|');
}

/**
 * Converts a quantity in a given unit into the commodity's base unit (kg or piece).
 * Enforces commodity-specific bori weights: never assumes every bori weighs the same.
 */
export function convertToBaseUnit(quantity, unit, commodity) {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, reason: 'invalid_quantity', message: 'Quantity must be greater than zero.' };
  }

  const canonical = normalizeUnit(unit) || unit;
  const baseUnit = commodity?.base_unit || 'kg';

  if (baseUnit === 'piece') {
    if (canonical === 'piece') {
      return { ok: true, normalizedQty: qty, baseUnit: 'piece', unit: 'piece' };
    }
    return {
      ok: false,
      reason: 'unit_mismatch',
      message: `${commodity?.name || 'Commodity'} is tracked in pieces, not ${canonical}.`,
    };
  }

  // Base unit is 'kg'
  switch (canonical) {
    case 'kg':
      return { ok: true, normalizedQty: roundQty(qty), baseUnit: 'kg', unit: 'kg' };
    case 'gram':
      return { ok: true, normalizedQty: roundQty(qty * 0.001), baseUnit: 'kg', unit: 'gram' };
    case 'quintal':
      return { ok: true, normalizedQty: roundQty(qty * 100), baseUnit: 'kg', unit: 'quintal' };
    case 'ton':
      return { ok: true, normalizedQty: roundQty(qty * 1000), baseUnit: 'kg', unit: 'ton' };
    case 'bori': {
      const boriWeight = Number(commodity?.bori_weight_kg);
      if (!Number.isFinite(boriWeight) || boriWeight <= 0) {
        return {
          ok: false,
          reason: 'missing_bori_weight',
          message: `Bori weight is not configured for ${commodity?.name || 'this commodity'}. Specify quantity in kg or configure bori weight in Inventory.`,
        };
      }
      return {
        ok: true,
        normalizedQty: roundQty(qty * boriWeight),
        baseUnit: 'kg',
        unit: 'bori',
        boriWeightKg: boriWeight,
      };
    }
    case 'piece':
      return {
        ok: false,
        reason: 'unit_mismatch',
        message: `${commodity?.name || 'Commodity'} is tracked in kg. Please specify weight in kg/quintal or configure bori weight.`,
      };
    default:
      return { ok: false, reason: 'unknown_unit', message: `Unsupported unit "${unit}".` };
  }
}

export function calculateLineTotal({ quantity, unit, rate, rateUnit, commodity }) {
  const conv = convertToBaseUnit(quantity, unit, commodity);
  if (!conv.ok) return conv;

  const numRate = Number(rate);
  if (!Number.isFinite(numRate) || numRate < 0) {
    return { ok: false, reason: 'invalid_rate', message: 'Rate must be a valid non-negative number.' };
  }

  const effectiveRateUnit = normalizeUnit(rateUnit) || conv.unit;
  // Convert 1 unit of rateUnit into baseUnit (kg) to find per-kg price
  let rateInBaseUnit = numRate;
  if (effectiveRateUnit !== conv.baseUnit) {
    const oneRateUnit = convertToBaseUnit(1, effectiveRateUnit, commodity);
    if (!oneRateUnit.ok) {
      return oneRateUnit;
    }
    rateInBaseUnit = numRate / oneRateUnit.normalizedQty;
  }

  const totalAmount = Math.round(conv.normalizedQty * rateInBaseUnit * 100) / 100;
  return {
    ok: true,
    normalizedQty: conv.normalizedQty,
    baseUnit: conv.baseUnit,
    unit: conv.unit,
    rateUnit: effectiveRateUnit,
    effectiveRatePerBase: Math.round(rateInBaseUnit * 100) / 100,
    totalAmount,
  };
}

function roundQty(val) {
  return Math.round(val * 1000) / 1000;
}

