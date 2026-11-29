import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNumberPhrases } from '../server/src/parser/numberParser.js';
import { parseMandiCommand } from '../server/src/parser/commandParser.js';

const MOCK_PARTIES = [
  { id: 1, name: 'Ramesh Kumar', aliases: JSON.stringify(['ramesh', 'रमेश', 'ramesh ji']) },
  { id: 2, name: 'Suresh Traders', aliases: JSON.stringify(['suresh', 'सुरेश', 'suresh traders']) },
  { id: 3, name: 'Mohan Lal', aliases: JSON.stringify(['mohan', 'मोहन', 'mohan ji']) },
  { id: 4, name: 'Gupta Commission Agent', aliases: JSON.stringify(['gupta', 'गुप्ता', 'gupta ji']) },
  { id: 5, name: 'Rajesh Agro', aliases: JSON.stringify(['rajesh', 'राजेश', 'rajesh agro']) },
];

const MOCK_COMMODITIES = [
  { id: 1, name: 'Aloo', hindi_name: 'आलू', aliases: JSON.stringify(['potato', 'aalu', 'आलू']), base_unit: 'kg', bori_weight_kg: 50, avg_rate: 24 },
  { id: 2, name: 'Pyaz', hindi_name: 'प्याज़', aliases: JSON.stringify(['onion', 'pyaaz', 'प्याज', 'प्याज़']), base_unit: 'kg', bori_weight_kg: 50, avg_rate: 32 },
  { id: 3, name: 'Tamatar', hindi_name: 'टमाटर', aliases: JSON.stringify(['tomato', 'टमाटर']), base_unit: 'kg', bori_weight_kg: null, avg_rate: 38 },
  { id: 4, name: 'Gehun', hindi_name: 'गेहूँ', aliases: JSON.stringify(['wheat', 'gehu', 'गेहूं', 'गेहूँ']), base_unit: 'kg', bori_weight_kg: 50, avg_rate: 27 },
  { id: 5, name: 'Chawal', hindi_name: 'चावल', aliases: JSON.stringify(['rice', 'चावल']), base_unit: 'kg', bori_weight_kg: 25, avg_rate: 52 },
];

const ctx = { parties: MOCK_PARTIES, commodities: MOCK_COMMODITIES };

describe('Hindi/Hinglish Number & Fraction Normalization', () => {
  it('1. converts dedh kilo to 1.5 kilo', () => {
    assert.equal(normalizeNumberPhrases('dedh kilo tamatar'), '1.5 kilo tamatar');
  });

  it('2. converts dhai kilo to 2.5 kilo', () => {
    assert.equal(normalizeNumberPhrases('dhai kilo aloo'), '2.5 kilo aloo');
  });

  it('3. converts sawa kilo to 1.25 kilo', () => {
    assert.equal(normalizeNumberPhrases('sawa kilo pyaz'), '1.25 kilo pyaz');
  });

  it('4. converts paune do kilo to 1.75 kilo', () => {
    assert.equal(normalizeNumberPhrases('paune do kilo tamatar'), '1.75 kilo tamatar');
  });

  it('5. converts saadhe teen kilo to 3.5 kilo', () => {
    assert.equal(normalizeNumberPhrases('saadhe teen kilo chawal'), '3.5 kilo chawal');
  });

  it('6. converts compound Hindi numbers like do hazaar paanch sau', () => {
    assert.equal(normalizeNumberPhrases('Ramesh ne do hazaar paanch sau rupaye diye'), 'Ramesh ne 2500 rupaye diye');
  });

  it('7. converts Devanagari digits and basic Hindi number words', () => {
    assert.equal(normalizeNumberPhrases('रमेश को ६० किलो आलू दिए, पच्चीस रुपये किलो'), 'रमेश को 60 किलो आलू दिए, 25 रुपये किलो');
  });

  it('8. does not convert "ke saath" into 60', () => {
    assert.equal(normalizeNumberPhrases('Ramesh ke saath 10 kilo aloo'), 'Ramesh ke saath 10 kilo aloo');
  });
});

describe('Deterministic Mandi Command Parser (30+ cases)', () => {
  it('9. parses standard Hinglish sale with rate', () => {
    const res = parseMandiCommand('Ramesh ko 60 kilo aloo diye, rate 25 rupaye kilo.', ctx);
    assert.equal(res.intent, 'sale');
    assert.equal(res.party, 'Ramesh Kumar');
    assert.equal(res.commodity, 'Aloo');
    assert.equal(res.quantity, 60);
    assert.equal(res.unit, 'kg');
    assert.equal(res.normalizedQty, 60);
    assert.equal(res.rate, 25);
    assert.equal(res.totalAmount, 1500);
    assert.equal(res.needsClarification, false);
  });

  it('10. parses Devanagari Hindi sale command', () => {
    const res = parseMandiCommand('रमेश को ६० किलो आलू दिए, २५ रुपये किलो', ctx);
    assert.equal(res.intent, 'sale');
    assert.equal(res.party, 'Ramesh Kumar');
    assert.equal(res.commodity, 'Aloo');
    assert.equal(res.quantity, 60);
    assert.equal(res.rate, 25);
    assert.equal(res.totalAmount, 1500);
    assert.equal(res.needsClarification, false);
  });

  it('11. parses sale with partial payment', () => {
    const res = parseMandiCommand('Ramesh ko 50 kilo aloo diye 24 rupaye kilo, 500 rupaye jama kiye', ctx);
    assert.equal(res.intent, 'sale');
    assert.equal(res.totalAmount, 1200);
    assert.equal(res.paidAmount, 500);
    assert.equal(res.remainingAmount, 700);
    assert.equal(res.paymentMode, 'partial');
  });

  it('12. parses cash sale', () => {
    const res = parseMandiCommand('Rajesh Agro ko 40 kilo pyaz becha 35 rupaye kilo cash', ctx);
    assert.equal(res.intent, 'sale');
    assert.equal(res.party, 'Rajesh Agro');
    assert.equal(res.totalAmount, 1400);
    assert.equal(res.paidAmount, 1400);
    assert.equal(res.remainingAmount, 0);
    assert.equal(res.paymentMode, 'cash');
  });

  it('13. parses purchase with quintal unit and rate per quintal', () => {
    const res = parseMandiCommand('Suresh se 2 quintal gehun kharida 2600 rupaye quintal', ctx);
    assert.equal(res.intent, 'purchase');
    assert.equal(res.party, 'Suresh Traders');
    assert.equal(res.commodity, 'Gehun');
    assert.equal(res.quantity, 2);
    assert.equal(res.unit, 'quintal');
    assert.equal(res.normalizedQty, 200);
    assert.equal(res.totalAmount, 5200);
    assert.equal(res.needsClarification, false);
  });

  it('14. parses purchase with bori unit using commodity-specific bori weight (Chawal = 25kg)', () => {
    const res = parseMandiCommand('Gupta ji se 10 bori chawal kharida 50 rupaye kilo', ctx);
    assert.equal(res.intent, 'purchase');
    assert.equal(res.party, 'Gupta Commission Agent');
    assert.equal(res.commodity, 'Chawal');
    assert.equal(res.quantity, 10);
    assert.equal(res.unit, 'bori');
    assert.equal(res.normalizedQty, 250);
    assert.equal(res.totalAmount, 12500);
  });

  it('15. refuses bori conversion when commodity has no configured bori weight (Tamatar)', () => {
    const res = parseMandiCommand('Rajesh ko 5 bori tamatar diye 800 rupaye bori', ctx);
    assert.equal(res.needsClarification, true);
    assert.ok(res.missingFields.includes('missing_bori_weight'));
  });

  it('16. parses gram to kg conversion', () => {
    const res = parseMandiCommand('Ramesh ko 500 gram pyaz diya 40 rupaye kilo', ctx);
    assert.equal(res.normalizedQty, 0.5);
    assert.equal(res.totalAmount, 20);
  });

  it('17. parses ton to kg conversion', () => {
    const res = parseMandiCommand('Suresh se 1 ton aloo kharida 20 rupaye kilo', ctx);
    assert.equal(res.normalizedQty, 1000);
    assert.equal(res.totalAmount, 20000);
  });

  it('18. parses fraction quantity in sale (paune do kilo)', () => {
    const res = parseMandiCommand('Mohan ko paune do kilo tamatar diye 40 rupaye kilo', ctx);
    assert.equal(res.quantity, 1.75);
    assert.equal(res.totalAmount, 70);
  });

  it('19. parses payment_received ("Ramesh ne 2000 rupaye diye")', () => {
    const res = parseMandiCommand('Ramesh ne 2000 rupaye diye', ctx);
    assert.equal(res.intent, 'payment_received');
    assert.equal(res.party, 'Ramesh Kumar');
    assert.equal(res.amount, 2000);
    assert.equal(res.needsClarification, false);
  });

  it('20. parses payment_received with "se mile" phrasing', () => {
    const res = parseMandiCommand('Rajesh se paanch sau rupaye mile', ctx);
    assert.equal(res.intent, 'payment_received');
    assert.equal(res.party, 'Rajesh Agro');
    assert.equal(res.amount, 500);
  });

  it('21. parses payment_made ("Mohan ko 1500 rupaye diye")', () => {
    const res = parseMandiCommand('Mohan ko 1500 rupaye diye', ctx);
    assert.equal(res.intent, 'payment_made');
    assert.equal(res.party, 'Mohan Lal');
    assert.equal(res.amount, 1500);
    assert.equal(res.needsClarification, false);
  });

  it('22. parses stock_received ("Aaj 20 bori gehun aaya")', () => {
    const res = parseMandiCommand('Aaj 20 bori gehun aaya', ctx);
    assert.equal(res.intent, 'stock_received');
    assert.equal(res.commodity, 'Gehun');
    assert.equal(res.quantity, 20);
    assert.equal(res.unit, 'bori');
    assert.equal(res.normalizedQty, 1000);
    assert.equal(res.needsClarification, false);
  });

  it('23. classifies "Suresh se 10 bori gehun aaya" as purchase, not anonymous stock_received', () => {
    const res = parseMandiCommand('Suresh se 10 bori gehun aaya 25 rupaye kilo', ctx);
    assert.equal(res.intent, 'purchase');
    assert.equal(res.party, 'Suresh Traders');
    assert.equal(res.normalizedQty, 500);
  });

  it('24. detects missing rate and asks for clarification instead of inventing', () => {
    const res = parseMandiCommand('Ramesh ko 50 kilo aloo diye', ctx);
    assert.equal(res.intent, 'sale');
    assert.equal(res.needsClarification, true);
    assert.ok(res.missingFields.includes('rate'));
  });

  it('25. detects unknown party and asks for clarification', () => {
    const res = parseMandiCommand('Brijesh ko 20 kilo aloo diye 25 rupaye kilo', ctx);
    assert.equal(res.needsClarification, true);
    assert.ok(res.missingFields.includes('unknown_party'));
    assert.equal(res.party, 'Brijesh');
  });

  it('26. parses balance_query', () => {
    const res = parseMandiCommand('Ramesh ka kitna balance hai?', ctx);
    assert.equal(res.intent, 'balance_query');
    assert.equal(res.isQuery, true);
    assert.equal(res.party, 'Ramesh Kumar');
  });

  it('27. parses inventory_query', () => {
    const res = parseMandiCommand('Kitna aloo bacha hai?', ctx);
    assert.equal(res.intent, 'inventory_query');
    assert.equal(res.isQuery, true);
    assert.equal(res.commodity, 'Aloo');
  });

  it('28. parses sales_query for today', () => {
    const res = parseMandiCommand('Aaj ki total sale batao.', ctx);
    assert.equal(res.intent, 'sales_query');
    assert.equal(res.dateScope, 'today');
  });

  it('29. parses purchase_query for yesterday', () => {
    const res = parseMandiCommand('Kal kitni purchase hui thi?', ctx);
    assert.equal(res.intent, 'purchase_query');
    assert.equal(res.dateScope, 'yesterday');
  });

  it('30. parses transaction_history query for party', () => {
    const res = parseMandiCommand('Mohan ki last entry dikhao.', ctx);
    assert.equal(res.intent, 'transaction_history');
    assert.equal(res.party, 'Mohan Lal');
  });

  it('31. parses correction on pending draft ("Nahi, 60 kilo nahi, 50 kilo")', () => {
    const initial = parseMandiCommand('Ramesh ko 60 kilo aloo diye, rate 25 rupaye kilo.', ctx);
    const corrected = parseMandiCommand('Nahi, 60 kilo nahi, 50 kilo.', { ...ctx, pendingDraft: { payload: initial } });
    assert.equal(corrected.intent, 'sale');
    assert.equal(corrected.isCorrection, true);
    assert.equal(corrected.quantity, 50);
    assert.equal(corrected.rate, 25);
    assert.equal(corrected.totalAmount, 1250);
  });

  it('32. parses undo commands ("Undo karo", "Last transaction cancel karo", "Pichli entry hatao")', () => {
    assert.equal(parseMandiCommand('Undo karo.', ctx).intent, 'undo');
    assert.equal(parseMandiCommand('Last transaction cancel karo.', ctx).intent, 'undo');
    assert.equal(parseMandiCommand('Pichli entry hatao.', ctx).intent, 'undo');
  });

  it('33. parses hands-free voice confirmation and cancellation with punctuation & Devanagari', () => {
    const initial = parseMandiCommand('Ramesh ko 60 kilo aloo diye, rate 25 rupaye kilo.', ctx);
    assert.equal(parseMandiCommand('Haan, save kar do.', { ...ctx, pendingDraft: { payload: initial } }).intent, 'confirm_pending');
    assert.equal(parseMandiCommand('हाँ', { ...ctx, pendingDraft: { payload: initial } }).intent, 'confirm_pending');
    assert.equal(parseMandiCommand('Theek hai.', { ...ctx, pendingDraft: { payload: initial } }).intent, 'confirm_pending');
    assert.equal(parseMandiCommand('Rehne do.', { ...ctx, pendingDraft: { payload: initial } }).intent, 'cancel_pending');
  });

  it('34. parses hands-free undo confirmation and cancellation', () => {
    const pendingUndo = { id: 99 };
    assert.equal(parseMandiCommand('Haan reverse karo.', { ...ctx, pendingUndo }).intent, 'confirm_undo');
    assert.equal(parseMandiCommand('Cancel.', { ...ctx, pendingUndo }).intent, 'cancel_undo');
  });

  it('35. parses zero-touch voice navigation and receipt commands', () => {
    assert.equal(parseMandiCommand('Dashboard dikhao.', ctx).target, 'dashboard');
    assert.equal(parseMandiCommand('Inventory dikhao.', ctx).target, 'inventory');
    const khata = parseMandiCommand('Ramesh ka khata kholo.', ctx);
    assert.equal(khata.intent, 'navigate');
    assert.equal(khata.target, 'parties');
    assert.equal(khata.party, 'Ramesh Kumar');
    assert.equal(parseMandiCommand('WhatsApp receipt dikhao.', ctx).intent, 'open_receipt');
    assert.equal(parseMandiCommand('Receipt band karo.', ctx).intent, 'close_modal');
  });
});

describe('Indian Regional Languages Support (Marathi, Gujarati, Punjabi, Tamil, Telugu, Bengali)', () => {
  it('36. Marathi: parses Devanagari Marathi sale, stock query, and voice confirmation', () => {
    const sale = parseMandiCommand('रमेशला ६० किलो बटाटे दिले, २५ रुपये किलो.', ctx);
    assert.equal(sale.intent, 'sale');
    assert.equal(sale.detectedLanguage, 'mr');
    assert.equal(sale.party, 'Ramesh Kumar');
    assert.equal(sale.commodity, 'Aloo');
    assert.equal(sale.quantity, 60);
    assert.equal(sale.rate, 25);
    assert.equal(sale.totalAmount, 1500);

    const query = parseMandiCommand('बटाटे किती शिल्लक आहेत?', ctx);
    assert.equal(query.intent, 'inventory_query');
    assert.equal(query.commodity, 'Aloo');

    const confirm = parseMandiCommand('हो, सेव्ह करा.', { ...ctx, pendingDraft: { payload: sale } });
    assert.equal(confirm.intent, 'confirm_pending');
  });

  it('37. Gujarati: parses Gujarati script sale, Romanized Gujarati, and confirmation', () => {
    const sale = parseMandiCommand('રમેશને ૬૦ કિલો બટાકા આપ્યા, ૨૫ રૂપિયા કિલો.', ctx);
    assert.equal(sale.intent, 'sale');
    assert.equal(sale.detectedLanguage, 'gu');
    assert.equal(sale.party, 'Ramesh Kumar');
    assert.equal(sale.commodity, 'Aloo');
    assert.equal(sale.quantity, 60);
    assert.equal(sale.totalAmount, 1500);

    const rom = parseMandiCommand('Ramesh ne 40 kilo dungri aapya, 35 rupiya kilo.', ctx);
    assert.equal(rom.intent, 'sale');
    assert.equal(rom.commodity, 'Pyaz');
    assert.equal(rom.totalAmount, 1400);

    const confirm = parseMandiCommand('હા, સેવ કરો.', { ...ctx, pendingDraft: { payload: sale } });
    assert.equal(confirm.intent, 'confirm_pending');

    const cancelGu = parseMandiCommand('ના.', { ...ctx, pendingDraft: { payload: sale } });
    assert.equal(cancelGu.intent, 'cancel_pending');

    const balGu = parseMandiCommand('રમેશ ના ૫૦૦ રૂપિયા કેટલું બાકી?', ctx);
    assert.equal(balGu.intent, 'balance_query');
    assert.equal(balGu.party, 'Ramesh Kumar');
  });

  it('38. Punjabi: parses Gurmukhi Punjabi sale, purchase, inventory query, and confirmation', () => {
    const sale = parseMandiCommand('ਰਮੇਸ਼ ਨੂੰ ੬੦ ਕਿਲੋ ਆਲੂ ਦਿੱਤੇ, ੨੫ ਰੁਪਏ ਕਿਲੋ.', ctx);
    assert.equal(sale.intent, 'sale');
    assert.equal(sale.detectedLanguage, 'pa');
    assert.equal(sale.party, 'Ramesh Kumar');
    assert.equal(sale.commodity, 'Aloo');
    assert.equal(sale.totalAmount, 1500);

    const purch = parseMandiCommand('Suresh ton 2 quintal kanak kharidiya, 2600 rupaye quintal.', ctx);
    assert.equal(purch.intent, 'purchase');
    assert.equal(purch.party, 'Suresh Traders');
    assert.equal(purch.commodity, 'Gehun');
    assert.equal(purch.normalizedQty, 200);
    assert.equal(purch.totalAmount, 5200);

    const query = parseMandiCommand('ਕਣਕ ਕਿੰਨੀ ਬਚੀ ਹੈ?', ctx);
    assert.equal(query.intent, 'inventory_query');
    assert.equal(query.commodity, 'Gehun');

    const confirm = parseMandiCommand('ਹਾਂ, ਸੇਵ ਕਰੋ.', { ...ctx, pendingDraft: { payload: sale } });
    assert.equal(confirm.intent, 'confirm_pending');
  });

  it('39. Tamil: parses Tamil script & Tanglish sale and confirmation', () => {
    const sale = parseMandiCommand('ரமேஷுக்கு 60 கிலோ உருளைக்கிழங்கு கொடுத்தேன், 25 ரூபாய் கிலோ.', ctx);
    assert.equal(sale.intent, 'sale');
    assert.equal(sale.detectedLanguage, 'ta');
    assert.equal(sale.party, 'Ramesh Kumar');
    assert.equal(sale.commodity, 'Aloo');
    assert.equal(sale.totalAmount, 1500);

    const tanglish = parseMandiCommand('Ramesh ku 40 kilo vengayam koduthen, 35 roobai kilo.', ctx);
    assert.equal(tanglish.intent, 'sale');
    assert.equal(tanglish.commodity, 'Pyaz');
    assert.equal(tanglish.totalAmount, 1400);

    const confirm = parseMandiCommand('ஆமாம், சேமி.', { ...ctx, pendingDraft: { payload: sale } });
    assert.equal(confirm.intent, 'confirm_pending');
  });

  it('40. Telugu: parses Telugu script & Tenglish sale and confirmation', () => {
    const sale = parseMandiCommand('రమేష్ కు 60 కిలో బంగాళాదుంపలు ఇచ్చాను, 25 రూపాయలు కిలో.', ctx);
    assert.equal(sale.intent, 'sale');
    assert.equal(sale.detectedLanguage, 'te');
    assert.equal(sale.party, 'Ramesh Kumar');
    assert.equal(sale.commodity, 'Aloo');
    assert.equal(sale.totalAmount, 1500);

    const tenglish = parseMandiCommand('Ramesh ku 40 kilo ullipaya icchanu, 35 roopayalu kilo.', ctx);
    assert.equal(tenglish.intent, 'sale');
    assert.equal(tenglish.commodity, 'Pyaz');
    assert.equal(tenglish.totalAmount, 1400);

    const confirm = parseMandiCommand('అవును, సేవ్ చేయండి.', { ...ctx, pendingDraft: { payload: sale } });
    assert.equal(confirm.intent, 'confirm_pending');
  });

  it('41. Bengali: parses Bengali script & Banglish sale, digits, and confirmation', () => {
    const sale = parseMandiCommand('রমেশকে ৬০ কেজি আলু দিলাম, ২৫ টাকা কেজি.', ctx);
    assert.equal(sale.intent, 'sale');
    assert.equal(sale.detectedLanguage, 'bn');
    assert.equal(sale.party, 'Ramesh Kumar');
    assert.equal(sale.commodity, 'Aloo');
    assert.equal(sale.totalAmount, 1500);

    const banglish = parseMandiCommand('Ramesh ke 40 kg peyaj dilam, 35 taka kilo.', ctx);
    assert.equal(banglish.intent, 'sale');
    assert.equal(banglish.commodity, 'Pyaz');
    assert.equal(banglish.totalAmount, 1400);

    const confirm = parseMandiCommand('হ্যাঁ, সেভ করুন.', { ...ctx, pendingDraft: { payload: sale } });
    assert.equal(confirm.intent, 'confirm_pending');
  });
});

describe('Real Mandi Core (Crates/Bori Ledger, Kisan Patti & Arhat Charges)', () => {
  it('42. parses crate issue and return commands', () => {
    const issued = parseMandiCommand('Ramesh ko 10 crate diye.', ctx);
    assert.equal(issued.intent, 'container_movement');
    assert.equal(issued.party, 'Ramesh Kumar');
    assert.equal(issued.containerType, 'crate');
    assert.equal(issued.direction, 'issued');
    assert.equal(issued.quantity, 10);

    const returned = parseMandiCommand('Ramesh ne 5 crate wapas kiye.', ctx);
    assert.equal(returned.intent, 'container_movement');
    assert.equal(returned.direction, 'returned');
    assert.equal(returned.quantity, 5);
  });

  it('43. parses Kisan Patti and Arhat charges commands', () => {
    const pattiCtx = {
      ...ctx,
      parties: [...MOCK_PARTIES, { id: 6, name: 'Hariram Kisan', aliases: JSON.stringify(['hariram']) }],
    };
    const patti = parseMandiCommand('Hariram ki patti 100 kilo tamatar 40 rupaye kilo.', pattiCtx);
    assert.equal(patti.intent, 'farmer_patti');
    assert.equal(patti.party, 'Hariram Kisan');
    assert.equal(patti.commodity, 'Tamatar');
    assert.equal(patti.applyMandiCharges, true);

    const saleCharges = parseMandiCommand('Ramesh ko 100 kilo aloo diye 25 rupaye kilo 2% arhat hamali 30.', ctx);
    assert.equal(saleCharges.intent, 'sale');
    assert.equal(saleCharges.applyMandiCharges, true);
    assert.equal(saleCharges.arhatPct, 2);
    assert.equal(saleCharges.hamaliAmount, 30);
  });
});

