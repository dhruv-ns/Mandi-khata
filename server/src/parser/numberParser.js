const REGIONAL_DIGITS = {
  // Devanagari (Hindi / Marathi)
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  // Gujarati
  '૦': '0', '૧': '1', '૨': '2', '૩': '3', '૪': '4',
  '૫': '5', '૬': '6', '૭': '7', '૮': '8', '૯': '9',
  // Gurmukhi (Punjabi)
  '੦': '0', '੧': '1', '੨': '2', '੩': '3', '੪': '4',
  '੫': '5', '੬': '6', '੭': '7', '੮': '8', '੯': '9',
  // Bengali
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
  // Tamil
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4',
  '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
  // Telugu
  '౦': '0', '౧': '1', '౨': '2', '౩': '3', '౪': '4',
  '౫': '5', '౬': '6', '౭': '7', '౮': '8', '౯': '9',
};

export const HINDI_NUMBERS = {
  // Hindi / Hinglish
  ek: 1, एक: 1, do: 2, दो: 2, teen: 3, tin: 3, तीन: 3, char: 4, chaar: 4, चार: 4,
  paanch: 5, panch: 5, पांच: 5, पाँच: 5, chhe: 6, chhah: 6, che: 6, छह: 6, छः: 6,
  saat: 7, sat: 7, सात: 7, aath: 8, ath: 8, आठ: 8, nau: 9, नौ: 9, das: 10, दस: 10,
  gyarah: 11, ग्यारह: 11, barah: 12, बारह: 12, terah: 13, तेरह: 13, chaudah: 14, चौदह: 14,
  pandrah: 15, पंद्रह: 15, solah: 16, सोलह: 16, satrah: 17, सत्रह: 17, atharah: 18, अठारह: 18,
  unnis: 19, उन्नीस: 19, bees: 20, bis: 20, बीस: 20, pachees: 25, pachis: 25, पच्चीस: 25,
  tees: 30, tis: 30, तीस: 30, paintees: 35, पैंतीस: 35, chalis: 40, chaalis: 40, चालीस: 40,
  pachas: 50, pachaas: 50, पचास: 50, saath: 60, साठ: 60, sattar: 70, सत्तर: 70,
  assi: 80, अस्सी: 80, nabbe: 90, नब्बे: 90, sau: 100, so: 100, सौ: 100,
  hazaar: 1000, hazar: 1000, हजार: 1000, हज़ार: 1000, lakh: 100000, लाख: 100000,

  // Marathi additions
  don: 2, दोन: 2, paach: 5, पाच: 5, saha: 6, सहा: 6, daha: 10, दहा: 10,
  pandhra: 15, पंधरा: 15, vees: 20, वीस: 20, pachvees: 25, पंचवीस: 25,
  pannas: 50, पन्नास: 50, shambhar: 100, शंभर: 100,

  // Gujarati additions
  be: 2, બે: 2, tran: 3, ત્રણ: 3, એક: 1, ચાર: 4, પાંચ: 5, chha: 6, છ: 6,
  સાત: 7, આઠ: 8, nav: 9, નવ: 9, દસ: 10, vis: 20, વીસ: 20, ત્રીસ: 30, ચાલીસ: 40,
  પચાસ: 50, સાઠ: 60, સો: 100, હજાર: 1000,

  // Punjabi (Gurmukhi + Romanized)
  ikk: 1, ਇੱਕ: 1, ਦੋ: 2, tinn: 3, ਤਿੰਨ: 3, ਚਾਰ: 4, panj: 5, ਪੰਜ: 5,
  ਛੇ: 6, satt: 7, ਸੱਤ: 7, atth: 8, ਅੱਠ: 8, ਨੌਂ: 9, ਦਸ: 10, veeh: 20, ਵੀਹ: 20,
  teeh: 30, ਤੀਹ: 30, chali: 40, ਚਾਲੀ: 40, panjah: 50, ਪੰਜਾਹ: 50, ਸੱਠ: 60,
  ਸੌ: 100, ਹਜ਼ਾਰ: 1000, ਹਜਾਰ: 1000,

  // Tamil (தமிழ் + Romanized)
  onnu: 1, ondru: 1, ஒன்று: 1, ஒண்ணு: 1, rendu: 2, irandu: 2, இரண்டு: 2, ரெண்டு: 2,
  moonu: 3, moondru: 3, மூன்று: 3, மூணு: 3, naalu: 4, நான்கு: 4, நாலு: 4,
  anju: 5, aindhu: 5, ஐந்து: 5, அஞ்சு: 5, aaru: 6, ஆறு: 6, ezhu: 7, ஏழு: 7,
  ettu: 8, எட்டு: 8, onbadhu: 9, ஒன்பது: 9, pathu: 10, பத்து: 10,
  iruvathu: 20, இருபது: 20, muppathu: 30, முப்பது: 30, naarpathu: 40, நாற்பது: 40,
  aimbadhu: 50, ஐம்பது: 50, arubathu: 60, அறுபது: 60, nooru: 100, நூறு: 100,
  aayiram: 1000, ஆயிரம்: 1000,

  // Telugu (తెలుగు + Romanized)
  okati: 1, ఒకటి: 1, రెండు: 2, moodu: 3, మూడు: 3, naalugu: 4, నాలుగు: 4,
  aidu: 5, ఐదు: 5, ఆరు: 6, edu: 7, ఏడు: 7, enimidi: 8, ఎనిమిది: 8,
  tommidi: 9, తొమ్మిది: 9, padi: 10, పది: 10, iravai: 20, ఇరవై: 20,
  muppai: 30, ముప్పై: 30, nalabhai: 40, నలభై: 40, yaabhai: 50, యాభై: 50,
  aravai: 60, అరవై: 60, vanda: 100, వంద: 100, నూరు: 100, veyyi: 1000, వెయ్యి: 1000,

  // Bengali (বাংলা + Romanized)
  এক: 1, dui: 2, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, chhoy: 6, ছয়: 6,
  সাত: 7, aat: 8, আট: 8, noy: 9, নয়: 9, dosh: 10, দশ: 10,
  kuri: 20, bish: 20, কুড়ি: 20, বিশ: 20, trish: 30, ত্রিশ: 30, chollish: 40, চল্লিশ: 40,
  ponchash: 50, পঞ্চাশ: 50, shaat: 60, ষাট: 60, eksho: 100, একশো: 100, শো: 100,
  hajar: 1000, হাজার: 1000,
};

const STANDALONE_FRACTIONS = {
  aadha: 0.5, adha: 0.5, आधा: 0.5, ardha: 0.5, अर्धा: 0.5, adho: 0.5, અડધો: 0.5, ਅੱਧਾ: 0.5,
  arai: 0.5, அரை: 0.5, ara: 0.5, అర: 0.5, ordhek: 0.5, অর্ধেক: 0.5, আধা: 0.5,
  paav: 0.25, pao: 0.25, पाव: 0.25, kaal: 0.25, கால்: 0.25, పావు: 0.25, পোয়া: 0.25,
  dedh: 1.5, derh: 1.5, डेढ़: 1.5, deed: 1.5, दीड: 1.5, dodh: 1.5, દોઢ: 1.5, ਡੇਢ: 1.5,
  ondrarai: 1.5, ஒன்றரை: 1.5, okatinara: 1.5, ఒకటిన్నర: 1.5, দেড়: 1.5,
  dhai: 2.5, adhaai: 2.5, ढाई: 2.5, adich: 2.5, अडीच: 2.5, adhi: 2.5, અઢી: 2.5, ਢਾਈ: 2.5,
  rendarai: 2.5, இரண்டரை: 2.5, rendunnara: 2.5, రెండున్నర: 2.5, aarai: 2.5, আড়াই: 2.5,
  pauna: 0.75, पौना: 0.75, paun: 0.75, पाऊण: 0.75, પોણો: 0.75, ਪੌਣਾ: 0.75, mukkaal: 0.75, முக்கால்: 0.75, ముప్పావు: 0.75,
};

const PREFIX_FRACTIONS = {
  sawa: { mode: 'add', offset: 0.25 },
  savva: { mode: 'add', offset: 0.25 },
  sava: { mode: 'add', offset: 0.25 },
  सवा: { mode: 'add', offset: 0.25 },
  सव्वा: { mode: 'add', offset: 0.25 },
  સવા: { mode: 'add', offset: 0.25 },
  ਸਵਾ: { mode: 'add', offset: 0.25 },
  সওয়া: { mode: 'add', offset: 0.25 },

  paune: { mode: 'sub', offset: 0.25 },
  pavne: { mode: 'sub', offset: 0.25 },
  pona: { mode: 'sub', offset: 0.25 },
  पौने: { mode: 'sub', offset: 0.25 },
  पावणे: { mode: 'sub', offset: 0.25 },
  પોણા: { mode: 'sub', offset: 0.25 },
  ਪੌਣੇ: { mode: 'sub', offset: 0.25 },
  পৌনে: { mode: 'sub', offset: 0.25 },

  sadhe: { mode: 'add', offset: 0.5 },
  saadhe: { mode: 'add', offset: 0.5 },
  sade: { mode: 'add', offset: 0.5 },
  saade: { mode: 'add', offset: 0.5 },
  sada: { mode: 'add', offset: 0.5 },
  साढ़े: { mode: 'add', offset: 0.5 },
  साढे: { mode: 'add', offset: 0.5 },
  साडे: { mode: 'add', offset: 0.5 },
  સાડા: { mode: 'add', offset: 0.5 },
  ਸਾਢੇ: { mode: 'add', offset: 0.5 },
  সাড়ে: { mode: 'add', offset: 0.5 },
};

const MULTIPLIERS = {
  sau: 100, so: 100, सौ: 100, shambhar: 100, शंभर: 100, સો: 100, ਸੌ: 100,
  nooru: 100, நூறு: 100, vanda: 100, వంద: 100, నూరు: 100, শো: 100,
  hazaar: 1000, hazar: 1000, हजार: 1000, हज़ार: 1000, હજાર: 1000,
  ਹਜ਼ਾਰ: 1000, ਹਜਾਰ: 1000, aayiram: 1000, ஆயிரம்: 1000, veyyi: 1000, వెయ్యి: 1000, hajar: 1000, হাজার: 1000,
  lakh: 100000, लाख: 100000, લાખ: 100000, ਲੱਖ: 100000, লক্ষ: 100000,
};

export function convertDevanagariDigits(text) {
  return String(text || '').replace(/[०-९૦-૯੦-੯০-৯௦-௯౦-౯]/g, (d) => REGIONAL_DIGITS[d] ?? d);
}

function parseNumericToken(token) {
  if (!token) return null;
  const cleaned = token.replace(/,/g, '');
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    return Number.parseFloat(cleaned);
  }
  if (Object.hasOwn(HINDI_NUMBERS, token)) {
    return HINDI_NUMBERS[token];
  }
  return null;
}

/**
 * Normalizes numbers, multipliers, and fractions across Hindi, Marathi,
 * Gujarati, Punjabi, Tamil, Telugu, and Bengali into ASCII numeric tokens.
 */
export function normalizeNumberPhrases(rawText) {
  const withAsciiDigits = convertDevanagariDigits(rawText);
  const tokens = withAsciiDigits
    .replace(/([,?!;()₹])/g, ' $1 ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  const output = [];
  let i = 0;

  while (i < tokens.length) {
    const rawTok = tokens[i];
    const tok = rawTok.toLowerCase();
    const prevTok = i > 0 ? tokens[i - 1].toLowerCase() : '';

    // Avoid converting "ke saath" / "k saath" ("with") into 60
    if ((tok === 'saath' || tok === 'साठ') && (prevTok === 'ke' || prevTok === 'k' || prevTok === 'के')) {
      output.push(rawTok);
      i += 1;
      continue;
    }
    // Avoid converting "so" ("therefore") into 100 unless preceded by a multiplier base like "do so"
    if (tok === 'so' && parseNumericToken(prevTok) === null) {
      output.push(rawTok);
      i += 1;
      continue;
    }

    // 1. Prefix fractions
    if (Object.hasOwn(PREFIX_FRACTIONS, tok)) {
      const rule = PREFIX_FRACTIONS[tok];
      const nextRaw = tokens[i + 1] ? tokens[i + 1].toLowerCase() : '';
      const nextVal = parseNumericToken(nextRaw);

      if (nextVal !== null) {
        if (nextVal >= 100) {
          const factor = rule.mode === 'add' ? 1 + rule.offset : 1 - rule.offset;
          output.push(String(nextVal * factor));
          i += 2;
          continue;
        }
        const afterNextRaw = tokens[i + 2] ? tokens[i + 2].toLowerCase() : '';
        const mult = MULTIPLIERS[afterNextRaw];
        if (mult) {
          const base = rule.mode === 'add' ? nextVal + rule.offset : nextVal - rule.offset;
          output.push(String(base * mult));
          i += 3;
          continue;
        }
        const value = rule.mode === 'add' ? nextVal + rule.offset : nextVal - rule.offset;
        output.push(String(value));
        i += 2;
        continue;
      }

      if (rule.mode === 'add' && rule.offset === 0.25) {
        output.push('1.25');
        i += 1;
        continue;
      }
      if (rule.mode === 'sub' && rule.offset === 0.25) {
        output.push('0.75');
        i += 1;
        continue;
      }
    }

    // 2. Standalone fractions
    if (Object.hasOwn(STANDALONE_FRACTIONS, tok)) {
      const baseVal = STANDALONE_FRACTIONS[tok];
      const nextRaw = tokens[i + 1] ? tokens[i + 1].toLowerCase() : '';
      const mult = MULTIPLIERS[nextRaw];
      if (mult) {
        output.push(String(baseVal * mult));
        i += 2;
      } else {
        output.push(String(baseVal));
        i += 1;
      }
      continue;
    }

    // 3. Compound number expressions
    const firstVal = parseNumericToken(tok);
    if (firstVal !== null) {
      let total = 0;
      let current = firstVal;
      let j = i + 1;

      while (j < tokens.length) {
        const nextRaw = tokens[j].toLowerCase();
        if (nextRaw === 'so' && current >= 10) break;
        const mult = MULTIPLIERS[nextRaw];
        if (mult) {
          current = current * mult;
          total += current;
          current = 0;
          j += 1;
          continue;
        }
        const addVal = parseNumericToken(nextRaw);
        if (addVal !== null && total > 0 && current === 0 && addVal < 100) {
          current = addVal;
          j += 1;
          continue;
        }
        break;
      }

      const finalVal = total + current;
      output.push(String(finalVal));
      i = j;
      continue;
    }

    output.push(rawTok);
    i += 1;
  }

  return output.join(' ').replace(/\s+([,?!;])/g, '$1').trim();
}
