import { normalizeNumberPhrases } from './numberParser.js';
import {
  buildConfirmationSpeech,
  detectLanguage,
  preprocessRegionalKeywords,
  REGIONAL_COMMODITY_ALIASES,
  REGIONAL_PARTY_ALIASES,
} from './regionalMappings.js';
import { calculateLineTotal, getAllUnitWordsPattern, normalizeUnit } from './unitParser.js';

const UNIT_PATTERN = getAllUnitWordsPattern();

function safeJsonArray(val) {
  if (Array.isArray(val)) return val;
  try {
    const parsed = JSON.parse(val || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholePhrase(text, phrase) {
  if (!phrase) return false;
  const escaped = escapeRegex(phrase.trim().toLowerCase());
  const regex = new RegExp(`(?:^|[\\s,.;:!?()'"-])${escaped}(?:$|[\\s,.;:!?()'"-])`, 'i');
  return regex.test(text);
}

/**
 * Matches a party from the DB using full name, aliases, and unique first-word matches.
 */
export function matchParty(normalizedText, parties = []) {
  const lower = normalizedText.toLowerCase();
  const candidates = [];

  for (const party of parties) {
    const aliases = safeJsonArray(party.aliases);
    const regional = REGIONAL_PARTY_ALIASES[party.name.toLowerCase()] || [];
    const terms = [party.name, ...aliases, ...regional].filter(Boolean);
    const firstWord = party.name.trim().split(/\s+/)[0];
    if (firstWord && firstWord.length >= 3) {
      terms.push(firstWord);
    }

    let bestScore = 0;
    let matchedTerm = null;
    for (const term of terms) {
      if (containsWholePhrase(lower, term)) {
        const score = term.toLowerCase() === party.name.toLowerCase() ? term.length + 20 : term.length;
        if (score > bestScore) {
          bestScore = score;
          matchedTerm = term;
        }
      }
    }

    if (bestScore > 0) {
      candidates.push({ party, score: bestScore, matchedTerm });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length === 0) {
    return { matched: null, ambiguous: false, candidates: [] };
  }
  if (candidates.length > 1 && candidates[0].score === candidates[1].score) {
    return { matched: null, ambiguous: true, candidates: candidates.map((c) => c.party) };
  }
  return { matched: candidates[0].party, ambiguous: false, candidates: [candidates[0].party] };
}

function extractUnmatchedPartyName(normalizedText) {
  const stopWords = new Set([
    'aaj', 'kal', 'abhi', 'mujhe', 'humko', 'hamko', 'total', 'last', 'pichli', 'pichla',
    'kitna', 'kitni', 'kitne', 'kya', 'nahi', 'haan', 'stock', 'rate', 'cash', 'udhar',
  ]);
  const m = normalizedText.match(/(?:^|,\s*)([a-zA-Z\u0900-\u0CFF]{2,}(?:\s+[a-zA-Z\u0900-\u0CFF]{2,})?)\s+(?:ko|se|ne|ki|ka|ke)\b/i);
  if (!m) return null;
  const candidate = m[1].trim();
  if (stopWords.has(candidate.toLowerCase())) return null;
  return candidate
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function matchCommodity(normalizedText, commodities = []) {
  const lower = normalizedText.toLowerCase();
  const candidates = [];

  for (const commodity of commodities) {
    const aliases = safeJsonArray(commodity.aliases);
    const regional = REGIONAL_COMMODITY_ALIASES[commodity.name.toLowerCase()] || [];
    const terms = [commodity.name, commodity.hindi_name, ...aliases, ...regional].filter(Boolean);

    let bestScore = 0;
    for (const term of terms) {
      if (containsWholePhrase(lower, term)) {
        const score = term.length;
        if (score > bestScore) bestScore = score;
      }
    }
    if (bestScore > 0) {
      candidates.push({ commodity, score: bestScore });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length === 0) return null;
  return candidates[0].commodity;
}

function extractQuantityAndUnit(text) {
  const regex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})(?=$|[\\s,.;:!?()'"-])`, 'i');
  const match = text.match(regex);
  if (match) {
    return {
      quantity: Number.parseFloat(match[1]),
      unit: normalizeUnit(match[2]),
      rawUnit: match[2],
      matchedText: match[0],
    };
  }
  return { quantity: null, unit: null, rawUnit: null, matchedText: null };
}

function extractRateAndUnit(text) {
  const p1 = new RegExp(
    `(?:rate|bhav|@|price)\\s*[:\\-]?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:rupaye|rupees|rs\\.?|₹|inr)?\\s*(?:per|\\/|prati|ke\\s+hisab\\s+se|ke\\s+bhav)?\\s*(${UNIT_PATTERN})?`,
    'i'
  );
  const m1 = text.match(p1);
  if (m1) {
    return {
      rate: Number.parseFloat(m1[1]),
      rateUnit: m1[2] ? normalizeUnit(m1[2]) : null,
      matchedText: m1[0],
    };
  }

  const p2 = new RegExp(
    `(\\d+(?:\\.\\d+)?)\\s*(?:(?:rupaye|rupees|rs\\.?|₹|inr)\\s*(?:per|\\/|prati|ke\\s+hisab\\s+se|ke)?\\s*|\\/\\s*)(${UNIT_PATTERN})(?=$|[\\s,.;:!?()'"-])`,
    'i'
  );
  const m2 = text.match(p2);
  if (m2) {
    return {
      rate: Number.parseFloat(m2[1]),
      rateUnit: normalizeUnit(m2[2]),
      matchedText: m2[0],
    };
  }

  const p3 = /(\d+(?:\.\d+)?)\s*(?:ke\s+bhav|ke\s+rate|bhav\s+se|rate\s+se)\b/i;
  const m3 = text.match(p3);
  if (m3) {
    return {
      rate: Number.parseFloat(m3[1]),
      rateUnit: null,
      matchedText: m3[0],
    };
  }

  return { rate: null, rateUnit: null, matchedText: null };
}

function extractMoneyAmounts(text) {
  const results = [];
  const regex = /(\d+(?:\.\d+)?)\s*(?:rupaye|rupees|rs\.?|₹|inr)\b/gi;
  let match;
  while ((match = regex.exec(text)) !== null) {
    results.push({ amount: Number.parseFloat(match[1]), index: match.index, raw: match[0] });
  }
  return results;
}

function extractPaymentInfo(text, rateMatchedText) {
  const lower = text.toLowerCase();
  const isCashFull = /\b(full\s+cash|nakad|nagad|cash\s+me|cash\s+mein|paid\s+full)\b/i.test(lower);
  const isCredit = /\b(udhar|udhaar|credit|khate\s+mein|khata\s+mein|baaki)\b/i.test(lower);

  const cleaned = rateMatchedText ? text.replace(rateMatchedText, ' ') : text;

  const partialMatch =
    cleaned.match(/(\d+(?:\.\d+)?)\s*(?:rupaye|rs\.?|₹)?\s*(?:jama|advance|mile|mila|diya|diye|cash\s+(?:diya|diye|mila|mile))/i) ||
    cleaned.match(/(?:paid|advance|jama)\s*(\d+(?:\.\d+)?)/i);

  if (partialMatch) {
    return {
      paymentMode: 'partial',
      paidAmount: Number.parseFloat(partialMatch[1]),
      explicitCash: isCashFull,
    };
  }

  if (isCashFull || (/\bcash\b/i.test(lower) && !isCredit)) {
    return { paymentMode: 'cash', paidAmount: null, explicitCash: true };
  }

  return { paymentMode: 'credit', paidAmount: 0, explicitCash: false };
}

function stripTrailingPunctuation(text) {
  return String(text || '')
    .trim()
    .replace(/^[.,!?;:"'।\s]+|[.,!?;:"'।\s]+$/g, '')
    .replace(/[,;।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAffirmativeCommand(lowerClean, allowUndoWords = false) {
  const basePattern =
    /^(?:ji\s+)?(?:haan|han|yes|yep|yeah|ok|okay|sure|bilkul|pakka|done|kar\s*do|kar\s*de|theek\s*hai|thik\s*hai|sahi\s*hai|save|save\s+karo|save\s+kar\s*do|confirm|confirm\s+karo|confirm\s+kar\s*do|haan\s+save(?:\s+karo|\s+kar\s*do)?|haan\s+confirm(?:\s+karo|\s+kar\s*do)?|yes\s+save|yes\s+confirm|ok\s+save|theek\s+hai\s+save\s+karo|haan\s+bilkul)$/i;
  if (basePattern.test(lowerClean)) return true;
  if (
    allowUndoWords &&
    /^(?:haan\s+)?(?:undo\s+karo|undo\s+kar\s*do|reverse\s+karo|reverse\s+kar\s*do|cancel\s+kar\s*do|hata\s+do|hatao)$/i.test(lowerClean)
  ) {
    return true;
  }
  return false;
}

function isNegativeCancelCommand(lowerClean) {
  return /^(?:no|nope|nahi|nahin|cancel|cancel\s+karo|cancel\s+kar\s*do|rehne\s+do|rahne\s+do|mat\s+save\s+karo|mat\s+karo|chhodo|chodo|band\s+karo|nahi\s+cancel|nahi\s+rehne\s+do|keep\s+it)$/i.test(
    lowerClean
  );
}

function detectPendingAction(normalizedText, pendingDraft, pendingUndo) {
  if (!pendingDraft && !pendingUndo) return null;
  const clean = stripTrailingPunctuation(normalizedText);
  const lower = clean.toLowerCase();

  if (pendingUndo) {
    if (isAffirmativeCommand(lower, true)) {
      return { intent: 'confirm_undo' };
    }
    if (isNegativeCancelCommand(lower)) {
      return { intent: 'cancel_undo' };
    }
    return null;
  }

  if (isAffirmativeCommand(lower, false)) {
    return { intent: 'confirm_pending' };
  }
  if (isNegativeCancelCommand(lower)) {
    return { intent: 'cancel_pending' };
  }

  const hasCorrectionCue =
    /\b(nahi|nahin|galat|galti|change|badlo|update|karein|karo)\b/i.test(lower) &&
    !/\b(undo|last\s+transaction|pichli\s+entry|last\s+entry)\b/i.test(lower);

  if (!hasCorrectionCue) return null;

  const replacementSegment = /\bnahi\b/i.test(normalizedText)
    ? normalizedText.split(/\bnahi\b/i).pop().trim()
    : normalizedText;

  const corrections = {};
  const qtyUnit = extractQuantityAndUnit(replacementSegment);
  if (qtyUnit.quantity !== null) {
    corrections.quantity = qtyUnit.quantity;
    if (qtyUnit.unit) corrections.unit = qtyUnit.unit;
  } else {
    const nums = replacementSegment.match(/\d+(?:\.\d+)?/g);
    if (nums && nums.length === 1 && !/\brate\b|\bbhav\b|\brupaye\b|\brs\b/i.test(replacementSegment)) {
      corrections.quantity = Number.parseFloat(nums[0]);
    }
  }

  const rateInfo = extractRateAndUnit(replacementSegment);
  if (rateInfo.rate !== null) {
    corrections.rate = rateInfo.rate;
    if (rateInfo.rateUnit) corrections.rateUnit = rateInfo.rateUnit;
  } else if (/\b(rate|bhav)\b/i.test(lower)) {
    const nums = replacementSegment.match(/\d+(?:\.\d+)?/g);
    if (nums && nums.length > 0) {
      corrections.rate = Number.parseFloat(nums[nums.length - 1]);
    }
  }

  const payMatch = replacementSegment.match(/(\d+(?:\.\d+)?)\s*(?:rupaye|rs\.?|₹)?\s*(?:jama|advance|cash|paid)/i);
  if (payMatch) {
    corrections.paidAmount = Number.parseFloat(payMatch[1]);
  }

  if (Object.keys(corrections).length === 0) {
    return null;
  }

  return {
    intent: 'correction',
    corrections,
    replacementSegment,
  };
}

function detectNavigationOrModalCommand(normalizedText, parties = []) {
  const clean = stripTrailingPunctuation(normalizedText);
  const lower = clean.toLowerCase();

  // Close open receipt / ledger modal
  if (/^(?:receipt|bill|ledger|modal|popup|window)?\s*(?:band\s+karo|close(?:\s+karo)?|hatao)$/i.test(lower)) {
    return { intent: 'close_modal' };
  }

  // Open WhatsApp receipt / bill
  if (
    /\b(?:whatsapp\s+receipt|receipt|bill)\b/i.test(lower) &&
    /\b(?:dikhao|kholo|banao|open|show|share)\b/i.test(lower) &&
    !/\b(?:last\s+entry|last\s+transaction|pichli\s+entry)\b/i.test(lower)
  ) {
    const partyMatch = matchParty(normalizedText, parties);
    return {
      intent: 'open_receipt',
      partyId: partyMatch.matched?.id || null,
      party: partyMatch.matched?.name || null,
    };
  }

  const hasNavVerb = /\b(dikhao|dikhaiye|kholo|kholiye|open|show|go\s+to|jao|le\s+chalo)\b/i.test(lower);
  if (!hasNavVerb) return null;

  // Party ledger direct open: "Ramesh ka khata kholo"
  const partyMatch = matchParty(normalizedText, parties);
  if (partyMatch.matched && /\b(khata|ledger|account|hisaab|hisab)\b/i.test(lower)) {
    return {
      intent: 'navigate',
      target: 'parties',
      partyId: partyMatch.matched.id,
      party: partyMatch.matched.name,
    };
  }

  if (/\b(dashboard|home|main\s+screen|overview)\b/i.test(lower)) {
    return { intent: 'navigate', target: 'dashboard' };
  }
  if (/\b(assistant|voice|mic)\b/i.test(lower)) {
    return { intent: 'navigate', target: 'assistant' };
  }
  if (/\b(inventory|godown|stock\s+page|stock\s+list)\b/i.test(lower)) {
    return { intent: 'navigate', target: 'inventory' };
  }
  if (/\b(parties|party|khata|customers|suppliers)\b/i.test(lower) && !/\b(balance|kitna)\b/i.test(lower)) {
    return { intent: 'navigate', target: 'parties' };
  }
  if (/\b(transactions|entries|len\s*den|bill\s+list)\b/i.test(lower) && !/\b(last|pichli|aakhiri)\b/i.test(lower)) {
    return { intent: 'navigate', target: 'transactions' };
  }
  if (/\b(reports|report|analytics|chart)\b/i.test(lower)) {
    return { intent: 'navigate', target: 'reports' };
  }
  if (/\b(settings|setting|profile)\b/i.test(lower)) {
    return { intent: 'navigate', target: 'settings' };
  }

  return null;
}

function detectDateScope(lower) {
  if (/\b(kal|yesterday)\b/i.test(lower)) return 'yesterday';
  if (/\b(mahine|month|is\s+mahine|monthly)\b/i.test(lower)) return 'month';
  if (/\b(hafte|week|is\s+hafte)\b/i.test(lower)) return 'week';
  return 'today';
}

export function parseMandiCommand(rawText, context = {}) {
  const { parties = [], commodities = [], pendingDraft = null, pendingUndo = null } = context;
  const originalTranscript = String(rawText || '').trim();

  if (!originalTranscript) {
    return {
      intent: 'unknown',
      needsClarification: true,
      missingFields: ['command'],
      clarificationPrompt: 'Kripya koi transaction ya sawal likhein ya Wispr Flow se bolein.',
      originalTranscript,
    };
  }

  const detectedLanguage = detectLanguage(originalTranscript);
  const normalizedNumbers = normalizeNumberPhrases(originalTranscript);
  const normalizedText = preprocessRegionalKeywords(normalizedNumbers);
  const lower = normalizedText.toLowerCase();

  // 0. Pending draft / pending undo confirmation, cancellation, or correction FIRST
  const pendingAction = detectPendingAction(normalizedText, pendingDraft, pendingUndo);
  if (pendingAction) {
    if (
      pendingAction.intent === 'confirm_pending' ||
      pendingAction.intent === 'cancel_pending' ||
      pendingAction.intent === 'confirm_undo' ||
      pendingAction.intent === 'cancel_undo'
    ) {
      return { ...pendingAction, originalTranscript, normalizedText };
    }

    const base = { ...pendingDraft.payload };
    if (pendingAction.corrections.quantity !== undefined) base.quantity = pendingAction.corrections.quantity;
    if (pendingAction.corrections.unit !== undefined) base.unit = pendingAction.corrections.unit;
    if (pendingAction.corrections.rate !== undefined) base.rate = pendingAction.corrections.rate;
    if (pendingAction.corrections.rateUnit !== undefined) base.rateUnit = pendingAction.corrections.rateUnit;
    if (pendingAction.corrections.paidAmount !== undefined) base.paidAmount = pendingAction.corrections.paidAmount;

    const newCom = matchCommodity(pendingAction.replacementSegment, commodities);
    if (newCom) {
      base.commodityId = newCom.id;
      base.commodity = newCom.name;
      base._commodityObj = newCom;
    } else if (base.commodityId) {
      base._commodityObj = commodities.find((c) => c.id === base.commodityId) || base._commodityObj;
    }
    const newPartyMatch = matchParty(pendingAction.replacementSegment, parties);
    if (newPartyMatch.matched) {
      base.partyId = newPartyMatch.matched.id;
      base.party = newPartyMatch.matched.name;
    }

    return revalidateAndFormat({
      ...base,
      intent: base.intent,
      isCorrection: true,
      originalTranscript,
      normalizedText,
      commodities,
      parties,
    });
  }

  // 1. Voice Navigation & Modal Controls (zero-touch UI control)
  const navAction = detectNavigationOrModalCommand(normalizedText, parties);
  if (navAction) {
    return {
      ...navAction,
      isNavigation: true,
      originalTranscript,
      normalizedText,
    };
  }

  // 2. Undo / Reversal intent
  if (
    /\b(undo|reverse)\b/i.test(lower) ||
    /\b(last|pichli|pichla|aakhiri)\s+(transaction|entry|bill|khata)\s*(cancel|hatao|hataye|reverse|delete|mita)/i.test(lower) ||
    /\b(cancel\s+last|pichli\s+entry\s+hatao|last\s+entry\s+hatao)\b/i.test(lower)
  ) {
    return {
      intent: 'undo',
      isQuery: false,
      needsClarification: false,
      originalTranscript,
      normalizedText,
      spokenResponse: 'Aap aakhiri confirmed transaction reverse karna chahte hain. Kya main reverse kar doon?',
    };
  }

  // 3. Entity matching
  const partyMatch = matchParty(normalizedText, parties);
  const commodity = matchCommodity(normalizedText, commodities);
  const qtyInfo = extractQuantityAndUnit(normalizedText);
  const rateInfo = extractRateAndUnit(normalizedText);
  const moneyAmounts = extractMoneyAmounts(normalizedText);

  // 4. Query Detection
  const hasQuestionCue =
    /[?]/.test(normalizedText) ||
    /\b(kitna|kitni|kitne|batao|bataiye|dikhao|dikhaiye|kya|how\s+much|show|check|status)\b/i.test(lower);

  if (/\b(last|pichli|pichla|aakhiri)\s+(entry|transaction|bill)\b/i.test(lower) || /\b(history)\b/i.test(lower)) {
    return {
      intent: 'transaction_history',
      isQuery: true,
      partyId: partyMatch.matched?.id || null,
      party: partyMatch.matched?.name || extractUnmatchedPartyName(normalizedText) || null,
      originalTranscript,
      normalizedText,
    };
  }

  if (
    /\b(balance|khata|hisab|hisaab|baaki|baki|outstanding|lena\s+hai|dena\s+hai)\b/i.test(lower) &&
    !qtyInfo.quantity
  ) {
    const unknownName = !partyMatch.matched ? extractUnmatchedPartyName(normalizedText) : null;
    return {
      intent: 'balance_query',
      isQuery: true,
      partyId: partyMatch.matched?.id || null,
      party: partyMatch.matched?.name || unknownName || null,
      ambiguousParty: partyMatch.ambiguous,
      partyCandidates: partyMatch.candidates,
      originalTranscript,
      normalizedText,
    };
  }

  if (
    (/\b(stock|inventory|godown|bacha|bache|bachi|available)\b/i.test(lower) || (hasQuestionCue && commodity)) &&
    !/\b(diye|diya|becha|kharida|kharide|aaya|aaye)\b/i.test(lower)
  ) {
    return {
      intent: 'inventory_query',
      isQuery: true,
      commodityId: commodity?.id || null,
      commodity: commodity?.name || null,
      originalTranscript,
      normalizedText,
    };
  }

  if (/\b(sale|sales|bikri|becha)\b/i.test(lower) && hasQuestionCue && !qtyInfo.quantity) {
    return {
      intent: 'sales_query',
      isQuery: true,
      dateScope: detectDateScope(lower),
      originalTranscript,
      normalizedText,
    };
  }

  if (/\b(purchase|purchases|kharid|kharidi|kharida)\b/i.test(lower) && hasQuestionCue && !qtyInfo.quantity) {
    return {
      intent: 'purchase_query',
      isQuery: true,
      dateScope: detectDateScope(lower),
      originalTranscript,
      normalizedText,
    };
  }

  // 4b. Crate & Empty Bori Return Ledger Detection (when no produce commodity is involved)
  if (!commodity && /\b(crate|crates|khali\s+bori|empty\s+bag|empty\s+bags)\b/i.test(lower)) {
    const isBori = /\b(khali\s+bori|empty\s+bag|empty\s+bags)\b/i.test(lower);
    const containerType = isBori ? 'bori' : 'crate';
    const qtyMatch = normalizedText.match(/\b(\d+)\s*(?:crate|crates|khali\s+bori|empty\s+bag|empty\s+bags)\b/i) || normalizedText.match(/\b(\d+)\b/);
    const containerQty = qtyMatch ? Number.parseInt(qtyMatch[1], 10) : null;
    const isReturn = /\b(wapas|return|returned|mile|mila|aaye|aaya|aayi|jama)\b/i.test(lower) || /\bne\b/i.test(lower) || /\bse\b/i.test(lower);
    const direction = isReturn && !/\bko\b/i.test(lower) ? 'returned' : /\bwapas\b/i.test(lower) && /\bne\b/i.test(lower) ? 'returned' : /\bse\b/i.test(lower) ? 'returned' : 'issued';

    const unmatchedParty = !partyMatch.matched ? extractUnmatchedPartyName(normalizedText) : null;
    const missingFields = [];
    if (!partyMatch.matched) missingFields.push(unmatchedParty ? 'unknown_party' : 'party');
    if (!containerQty || containerQty <= 0) missingFields.push('quantity');

    const needsClarification = missingFields.length > 0 || partyMatch.ambiguous;
    const partyName = partyMatch.matched?.name || unmatchedParty || null;
    const clarificationPrompt = missingFields.includes('party')
      ? `Kis party ka ${containerType} entry hai?`
      : missingFields.includes('unknown_party')
        ? `Party "${unmatchedParty}" khata mein nahi mili.`
        : missingFields.includes('quantity')
          ? `Kitne ${containerType} ${direction} hue?`
          : null;

    return {
      intent: 'container_movement',
      detectedLanguage,
      isQuery: false,
      partyId: partyMatch.matched?.id || null,
      party: partyName,
      containerType,
      direction,
      quantity: containerQty,
      unit: containerType,
      totalAmount: 0,
      paidAmount: 0,
      remainingAmount: 0,
      needsClarification,
      missingFields,
      clarificationPrompt,
      spokenResponse: needsClarification
        ? clarificationPrompt
        : `${partyName}: ${containerQty} ${containerType} ${direction === 'issued' ? 'diye (issued)' : 'wapas mile (returned)'}. Kya main container khata update kar doon?`,
      originalTranscript,
      normalizedText,
    };
  }

  // 5. Transactional Intent Classification
  let intent = 'unknown';

  const isFarmerPatti = /\b(patti|parchi|kisan\s+patti|consignment)\b/i.test(lower);
  const hasSaleVerb = /\b(diye|diya|de\s+diya|de\s+diye|becha|beche|bechi|sold|sale|bheja|bheje)\b/i.test(lower);
  const hasPurchaseVerb = /\b(kharida|kharide|kharidi|liya|liye|bought|purchase|mangwaya|mangwaye)\b/i.test(lower);
  const hasArrivalVerb = /\b(aaya|aaye|aayi|aa\s+gaya|received|stock\s+add)\b/i.test(lower);
  const hasPaymentReceivedCue =
    (/\b(ne)\b/i.test(lower) && /\b(diye|diya|jama|bheje|bheja|mile|mila)\b/i.test(lower)) ||
    (/\b(se)\b/i.test(lower) && /\b(mile|mila|aaye|aaya|received|jama)\b/i.test(lower)) ||
    /\b(jama\s+karwaye|jama\s+kiya|payment\s+received|vasool)\b/i.test(lower);
  const hasPaymentMadeCue =
    (/\b(ko)\b/i.test(lower) && /\b(diye|diya|bheje|bheja|paid|bhugtan)\b/i.test(lower)) ||
    /\b(payment\s+made|paid\s+to)\b/i.test(lower);

  if (commodity || qtyInfo.quantity) {
    if (isFarmerPatti) {
      intent = 'farmer_patti';
    } else if (hasPurchaseVerb) {
      intent = 'purchase';
    } else if (hasSaleVerb) {
      intent = 'sale';
    } else if (hasArrivalVerb) {
      intent = partyMatch.matched || /\bse\b/i.test(lower) ? 'purchase' : 'stock_received';
    } else if (/\bko\b/i.test(lower)) {
      intent = 'sale';
    } else if (/\bse\b/i.test(lower)) {
      intent = 'purchase';
    }
  } else {
    if (hasPaymentReceivedCue && !/\bko\b/i.test(lower)) {
      intent = 'payment_received';
    } else if (hasPaymentMadeCue) {
      intent = 'payment_made';
    } else if (hasPaymentReceivedCue) {
      intent = 'payment_received';
    }
  }

  if (intent === 'unknown') {
    return {
      intent: 'unknown',
      needsClarification: true,
      missingFields: ['intent'],
      clarificationPrompt:
        'Samajh nahi aaya. Udaharan ke liye bolein: "Ramesh ko 60 kilo aloo diye, 25 rupaye kilo" ya "Ramesh ka balance kitna hai?"',
      originalTranscript,
      normalizedText,
    };
  }

  if (intent === 'payment_received' || intent === 'payment_made') {
    let amount = moneyAmounts.length > 0 ? moneyAmounts[0].amount : null;
    if (amount === null) {
      const bareNum = normalizedText.match(/\b(\d+(?:\.\d+)?)\b/);
      if (bareNum) amount = Number.parseFloat(bareNum[1]);
    }

    const unmatchedParty = !partyMatch.matched ? extractUnmatchedPartyName(normalizedText) : null;
    const missingFields = [];
    if (!partyMatch.matched) missingFields.push(unmatchedParty ? 'unknown_party' : 'party');
    if (!amount || amount <= 0) missingFields.push('amount');

    const needsClarification = missingFields.length > 0 || partyMatch.ambiguous;
    let clarificationPrompt = null;
    if (partyMatch.ambiguous) {
      clarificationPrompt = `Party naam clear nahi hai (${partyMatch.candidates.map((c) => c.name).join(' ya ')}). Kripya poora naam batayein.`;
    } else if (missingFields.includes('unknown_party')) {
      clarificationPrompt = `Party "${unmatchedParty}" khata mein nahi mili. Pehle Parties section mein add karein ya sahi naam bolein.`;
    } else if (missingFields.includes('party')) {
      clarificationPrompt = 'Kis party ka payment hai? Party ka naam batayein.';
    } else if (missingFields.includes('amount')) {
      clarificationPrompt = 'Kitne rupaye ka payment hai? Rashi batayein.';
    }

    const partyName = partyMatch.matched?.name || unmatchedParty || null;
    const spokenResponse = needsClarification
      ? clarificationPrompt
      : intent === 'payment_received'
        ? `${partyName} se ₹${amount.toLocaleString('en-IN')} payment received record karein?`
        : `${partyName} ko ₹${amount.toLocaleString('en-IN')} payment made record karein?`;

    return {
      intent,
      isQuery: false,
      partyId: partyMatch.matched?.id || null,
      party: partyName,
      amount,
      totalAmount: amount || 0,
      paidAmount: amount || 0,
      remainingAmount: 0,
      paymentMode: 'cash',
      needsClarification,
      missingFields,
      clarificationPrompt,
      spokenResponse,
      originalTranscript,
      normalizedText,
    };
  }

  const payInfo = extractPaymentInfo(normalizedText, rateInfo.matchedText);
  const unmatchedParty = !partyMatch.matched ? extractUnmatchedPartyName(normalizedText) : null;

  const arhatMatch =
    normalizedText.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s*(?:arhat|commission)/i) ||
    normalizedText.match(/(?:arhat|commission)\s*(\d+(?:\.\d+)?)\s*(?:%|percent)?/i);
  const hamaliMatch = normalizedText.match(/(?:hamali)\s*(\d+(?:\.\d+)?)/i);
  const tulaiMatch = normalizedText.match(/(?:tulai)\s*(\d+(?:\.\d+)?)/i);
  const peshgiMatch = normalizedText.match(/(?:peshgi|advance)\s*(\d+(?:\.\d+)?)/i);
  const applyMandiCharges =
    intent === 'farmer_patti' ||
    Boolean(arhatMatch || hamaliMatch || tulaiMatch || /\b(mandi\s+charges|with\s+charges|arhat|hamali|tulai)\b/i.test(lower));

  return revalidateAndFormat({
    intent,
    detectedLanguage,
    partyId: partyMatch.matched?.id || null,
    party: partyMatch.matched?.name || unmatchedParty || null,
    unmatchedPartyName: unmatchedParty,
    ambiguousParty: partyMatch.ambiguous,
    partyCandidates: partyMatch.candidates,
    commodityId: commodity?.id || null,
    commodity: commodity?.name || null,
    _commodityObj: commodity,
    quantity: qtyInfo.quantity,
    unit: qtyInfo.unit,
    rate: rateInfo.rate,
    rateUnit: rateInfo.rateUnit,
    paymentMode: payInfo.paymentMode,
    paidAmount: payInfo.paidAmount,
    explicitCash: payInfo.explicitCash,
    applyMandiCharges,
    arhatPct: arhatMatch ? Number.parseFloat(arhatMatch[1]) : null,
    hamaliAmount: hamaliMatch ? Number.parseFloat(hamaliMatch[1]) : null,
    tulaiAmount: tulaiMatch ? Number.parseFloat(tulaiMatch[1]) : null,
    peshgiDeducted: peshgiMatch ? Number.parseFloat(peshgiMatch[1]) : 0,
    originalTranscript,
    normalizedText,
    commodities,
    parties,
  });
}

function revalidateAndFormat(data) {
  const {
    intent,
    detectedLanguage = 'hi',
    partyId,
    party,
    unmatchedPartyName,
    ambiguousParty,
    partyCandidates = [],
    commodityId,
    commodity,
    _commodityObj,
    quantity,
    unit,
    rate,
    rateUnit,
    paymentMode,
    paidAmount,
    explicitCash,
    applyMandiCharges = false,
    arhatPct = null,
    hamaliAmount = null,
    tulaiAmount = null,
    peshgiDeducted = 0,
    isCorrection = false,
    originalTranscript,
    normalizedText,
  } = data;

  const missingFields = [];
  let unitError = null;

  if (intent !== 'stock_received') {
    if (!partyId) {
      missingFields.push(unmatchedPartyName ? 'unknown_party' : 'party');
    }
  }
  if (!commodityId) missingFields.push('commodity');
  if (!quantity || quantity <= 0) missingFields.push('quantity');
  if (!unit) missingFields.push('unit');
  if (intent !== 'stock_received' && (rate === null || rate === undefined)) {
    missingFields.push('rate');
  }

  let calc = null;
  const effectiveRate = rate !== null && rate !== undefined ? rate : intent === 'stock_received' ? _commodityObj?.avg_rate || 0 : null;

  if (_commodityObj && quantity > 0 && unit) {
    if (effectiveRate !== null && effectiveRate !== undefined) {
      calc = calculateLineTotal({
        quantity,
        unit,
        rate: effectiveRate,
        rateUnit: rateUnit || unit,
        commodity: _commodityObj,
      });
      if (!calc.ok) {
        unitError = calc.message;
        missingFields.push(calc.reason);
      }
    } else {
      const unitCheck = calculateLineTotal({
        quantity,
        unit,
        rate: 0,
        rateUnit: unit,
        commodity: _commodityObj,
      });
      if (!unitCheck.ok) {
        unitError = unitCheck.message;
        missingFields.push(unitCheck.reason);
      } else {
        calc = { normalizedQty: unitCheck.normalizedQty, baseUnit: unitCheck.baseUnit, unit: unitCheck.unit };
      }
    }
  }

  const totalAmount = calc?.totalAmount ?? (quantity && effectiveRate ? Math.round(quantity * effectiveRate * 100) / 100 : 0);
  const resolvedPaid =
    explicitCash && totalAmount > 0
      ? totalAmount
      : paidAmount !== null && paidAmount !== undefined
        ? Math.min(paidAmount, totalAmount || paidAmount)
        : 0;
  const resolvedMode =
    resolvedPaid >= totalAmount && totalAmount > 0
      ? 'cash'
      : resolvedPaid > 0
        ? 'partial'
        : paymentMode || 'credit';
  const remainingAmount = Math.max(0, Math.round((totalAmount - resolvedPaid) * 100) / 100);

  const needsClarification = missingFields.length > 0 || Boolean(ambiguousParty);

  let clarificationPrompt = null;
  if (ambiguousParty) {
    clarificationPrompt = `Party naam clear nahi hai (${partyCandidates.map((c) => c.name).join(' ya ')}). Kripya poora naam batayein.`;
  } else if (unitError) {
    clarificationPrompt = unitError;
  } else if (missingFields.includes('unknown_party')) {
    clarificationPrompt = `Party "${unmatchedPartyName}" khata mein nahi mili. Pehle Parties mein add karein ya sahi naam bolein.`;
  } else if (missingFields.includes('party')) {
    clarificationPrompt = 'Party ka naam missing hai. Kis trader/customer ke saath transaction hai?';
  } else if (missingFields.includes('commodity')) {
    clarificationPrompt = 'Commodity (maal) ka naam missing hai. Kaun sa item hai (jaise Aloo, Pyaz, Gehun)?';
  } else if (missingFields.includes('quantity') || missingFields.includes('unit')) {
    clarificationPrompt = 'Maatra (quantity aur unit, jaise 50 kilo ya 10 bori) clear nahi hai.';
  } else if (missingFields.includes('rate')) {
    const avgHint = _commodityObj?.avg_rate ? ` (Current avg rate: ₹${_commodityObj.avg_rate}/${_commodityObj.base_unit})` : '';
    clarificationPrompt = `${commodity} ka rate missing hai. Kitne rupaye per ${unit} hai?${avgHint}`;
  }

  let spokenResponse = clarificationPrompt;
  if (!needsClarification) {
    if (intent === 'farmer_patti') {
      spokenResponse = `${party} ki Kisan Patti: ${quantity} ${unit} ${commodity} @ ₹${effectiveRate}/${calc?.rateUnit || unit} (Gross ₹${totalAmount.toLocaleString('en-IN')}, Mandi charges & peshgi apply honge). Kya main Patti save kar doon?`;
    } else {
      spokenResponse = buildConfirmationSpeech(detectedLanguage, {
        intent,
        party,
        quantity,
        unit,
        commodity,
        effectiveRate,
        rateUnit: calc?.rateUnit || unit,
        totalAmount,
      });
    }
  }

  return {
    intent,
    detectedLanguage,
    isQuery: false,
    isCorrection,
    partyId: partyId || null,
    party: party || null,
    commodityId: commodityId || null,
    commodity: commodity || null,
    _commodityObj,
    quantity: quantity || null,
    unit: unit || null,
    normalizedQty: calc?.normalizedQty || null,
    baseUnit: calc?.baseUnit || _commodityObj?.base_unit || 'kg',
    rate: effectiveRate,
    rateUnit: calc?.rateUnit || rateUnit || unit || 'kg',
    totalAmount,
    paidAmount: resolvedPaid,
    remainingAmount,
    paymentMode: resolvedMode,
    applyMandiCharges,
    arhatPct,
    hamaliAmount,
    tulaiAmount,
    peshgiDeducted,
    needsClarification,
    missingFields,
    clarificationPrompt,
    spokenResponse,
    originalTranscript,
    normalizedText,
  };
}
