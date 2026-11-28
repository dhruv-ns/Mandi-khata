export function seedDatabase(db) {
  const existingBusiness = db.get('SELECT id FROM businesses LIMIT 1');
  if (existingBusiness) {
    return { seeded: false, reason: 'already_initialized' };
  }

  db.transaction(() => {
    db.run(
      `INSERT INTO businesses (id, name, owner_name, mandi_name, phone, address, upi_id, upi_name)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?)`,
      'Shree Ganesh Krishi Bhandar',
      'Vikram Singh',
      'Azadpur Sabzi Mandi',
      '9811011223',
      'Shop No. 42, Sabzi Mandi Yard, Delhi',
      'vikram.mandi@okicici',
      'Shree Ganesh Krishi Bhandar'
    );

    const defaultSettings = [
      ['allow_negative_stock', 'false'],
      ['tts_enabled', 'true'],
      ['tts_lang', 'hi-IN'],
      ['preferred_language', 'hi'],
      ['currency_symbol', '₹'],
      ['wispr_example_shortcut', 'Ctrl + Win'],
      ['enable_mandi_charges_by_default', 'false'],
      ['default_arhat_pct', '2'],
      ['default_hamali_per_bori', '10'],
      ['default_tulai_fee', '20'],
      ['default_bardan_fee', '0'],
      ['default_apmc_cess_pct', '1'],
      ['active_operator_role', 'owner'],
      ['owner_pin', '0000'],
      ['munim_pin', '1234'],
    ];
    for (const [key, value] of defaultSettings) {
      db.run('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)', key, value);
    }

    const parties = [
      {
        name: 'Ramesh Kumar',
        aliases: ['ramesh', 'रमेश', 'ramesh bhai', 'ramesh ji'],
        role: 'customer',
        phone: '9810023456',
        whatsapp: '919810023456',
        address: 'Shop 12, Azadpur Sector B',
        opening: 2000,
        credit_limit: 5000,
        crates_balance: 12,
        boris_balance: 4,
        notes: 'Regular potato & onion buyer',
      },
      {
        name: 'Suresh Traders',
        aliases: ['suresh', 'सुरेश', 'suresh traders', 'suresh bhai'],
        role: 'supplier',
        phone: '9822034567',
        whatsapp: '919822034567',
        address: 'Indore Wholesale Mandi',
        opening: -4500,
        credit_limit: 25000,
        crates_balance: 0,
        boris_balance: -10,
        notes: 'Onion and potato wholesale supplier',
      },
      {
        name: 'Mohan Lal',
        aliases: ['mohan', 'मोहन', 'mohan lal', 'mohan ji'],
        role: 'both',
        phone: '9833045678',
        whatsapp: '919833045678',
        address: 'Narela Grain Market',
        opening: 1200,
        credit_limit: 10000,
        crates_balance: 0,
        boris_balance: 6,
        notes: 'Trades in wheat and rice',
      },
      {
        name: 'Gupta Commission Agent',
        aliases: ['gupta', 'गुप्ता', 'gupta ji', 'gupta commission', 'gupta agent'],
        role: 'supplier',
        phone: '9844056789',
        whatsapp: '919844056789',
        address: 'Karnal Mandi Gate 2',
        opening: -6000,
        credit_limit: 30000,
        crates_balance: 0,
        boris_balance: 0,
        notes: 'Commission agent for grain & rice',
      },
      {
        name: 'Rajesh Agro',
        aliases: ['rajesh', 'राजेश', 'rajesh agro', 'rajesh ji'],
        role: 'customer',
        phone: '9855067890',
        whatsapp: '919855067890',
        address: 'Okhla Subzi Mandi',
        opening: 3500,
        credit_limit: 8000,
        crates_balance: 8,
        boris_balance: 0,
        notes: 'Daily vegetable retailer',
      },
      {
        name: 'Hariram Kisan',
        aliases: ['hariram', 'हरिराम', 'hariram kisan', 'kisan'],
        role: 'farmer',
        phone: '9866078901',
        whatsapp: '919866078901',
        address: 'Sonipat Village Mandi Route',
        opening: -1500,
        credit_limit: 0,
        crates_balance: 5,
        boris_balance: 0,
        notes: 'Consignment farmer for potatoes & tomatoes',
      },
    ];

    const partyIds = {};
    for (const p of parties) {
      const res = db.run(
        `INSERT INTO parties (
          business_id, name, aliases, role, phone, whatsapp_number, address,
          opening_balance, net_balance, credit_limit, crates_balance, boris_balance, notes
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        p.name,
        JSON.stringify(p.aliases),
        p.role,
        p.phone,
        p.whatsapp,
        p.address,
        p.opening,
        p.opening,
        p.credit_limit,
        p.crates_balance,
        p.boris_balance,
        p.notes
      );
      partyIds[p.name] = Number(res.lastInsertRowid);
    }

    const commodities = [
      {
        name: 'Aloo',
        hindi_name: 'आलू',
        aliases: ['aloo', 'aalu', 'alu', 'potato', 'potatoes', 'आलू'],
        base_unit: 'kg',
        default_unit: 'kg',
        bori_weight_kg: 50,
        stock_qty: 650,
        avg_rate: 24,
        min_stock_threshold: 150,
      },
      {
        name: 'Pyaz',
        hindi_name: 'प्याज़',
        aliases: ['pyaz', 'pyaaz', 'piaaz', 'piaz', 'onion', 'onions', 'प्याज', 'प्याज़'],
        base_unit: 'kg',
        default_unit: 'kg',
        bori_weight_kg: 50,
        stock_qty: 420,
        avg_rate: 32,
        min_stock_threshold: 120,
      },
      {
        name: 'Tamatar',
        hindi_name: 'टमाटर',
        aliases: ['tamatar', 'tamaatar', 'tomato', 'tomatoes', 'टमाटर'],
        base_unit: 'kg',
        default_unit: 'kg',
        bori_weight_kg: null,
        stock_qty: 90,
        avg_rate: 38,
        min_stock_threshold: 100,
      },
      {
        name: 'Gehun',
        hindi_name: 'गेहूँ',
        aliases: ['gehun', 'gehu', 'gehoon', 'wheat', 'गेहूं', 'गेहूँ'],
        base_unit: 'kg',
        default_unit: 'kg',
        bori_weight_kg: 50,
        stock_qty: 1200,
        avg_rate: 27,
        min_stock_threshold: 250,
      },
      {
        name: 'Chawal',
        hindi_name: 'चावल',
        aliases: ['chawal', 'chaawal', 'rice', 'basmati', 'चावल'],
        base_unit: 'kg',
        default_unit: 'kg',
        bori_weight_kg: 25,
        stock_qty: 800,
        avg_rate: 52,
        min_stock_threshold: 200,
      },
    ];

    const commodityIds = {};
    for (const c of commodities) {
      const res = db.run(
        `INSERT INTO commodities (business_id, name, hindi_name, aliases, base_unit, default_unit, bori_weight_kg, stock_qty, avg_rate, min_stock_threshold)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        c.name,
        c.hindi_name,
        JSON.stringify(c.aliases),
        c.base_unit,
        c.default_unit,
        c.bori_weight_kg,
        c.stock_qty,
        c.avg_rate,
        c.min_stock_threshold
      );
      commodityIds[c.name] = Number(res.lastInsertRowid);
    }

    const now = new Date();
    const daysAgoIso = (days, hour = 10, minute = 15) => {
      const d = new Date(now);
      d.setDate(d.getDate() - days);
      d.setHours(hour, minute, 0, 0);
      return d.toISOString().slice(0, 19).replace('T', ' ');
    };

    // Seed sample Lot / Vehicle arrivals
    db.run(
      `INSERT INTO lots (business_id, lot_number, commodity_id, supplier_party_id, vehicle_number, driver_name, initial_qty, remaining_qty, wastage_qty, rate, arrival_date, notes)
       VALUES (1, 'LOT-ALOO-101', ?, ?, 'UP-80-BT-4521', 'Mahendra', 650, 650, 0, 22, ?, 'Agra cold storage arrival')`,
      commodityIds.Aloo,
      partyIds['Suresh Traders'],
      daysAgoIso(4, 6, 30)
    );
    db.run(
      `INSERT INTO lots (business_id, lot_number, commodity_id, supplier_party_id, vehicle_number, driver_name, initial_qty, remaining_qty, wastage_qty, rate, arrival_date, notes)
       VALUES (1, 'LOT-PYAZ-204', ?, ?, 'MP-09-HG-8812', 'Raju Yadav', 420, 420, 0, 31, ?, 'Indore mandi fresh onion')`,
      commodityIds.Pyaz,
      partyIds['Suresh Traders'],
      daysAgoIso(2, 5, 45)
    );
    db.run(
      `INSERT INTO lots (business_id, lot_number, commodity_id, supplier_party_id, vehicle_number, driver_name, initial_qty, remaining_qty, wastage_qty, rate, arrival_date, notes)
       VALUES (1, 'LOT-TOM-309', ?, ?, 'HR-10-AC-1904', 'Kishan', 100, 90, 10, 38, ?, 'Sonipat local harvest (10 kg transit spoilage)')`,
      commodityIds.Tamatar,
      partyIds['Hariram Kisan'],
      daysAgoIso(1, 6, 15)
    );

    // Seed container balances history
    db.run(
      `INSERT INTO container_movements (business_id, party_id, container_type, direction, qty, notes, created_at)
       VALUES (1, ?, 'crate', 'issued', 12, 'Issued plastic crates with vegetable order', ?)`,
      partyIds['Ramesh Kumar'],
      daysAgoIso(3, 9, 45)
    );
    db.run(
      `INSERT INTO container_movements (business_id, party_id, container_type, direction, qty, notes, created_at)
       VALUES (1, ?, 'crate', 'issued', 8, 'Issued tomato crates', ?)`,
      partyIds['Rajesh Agro'],
      daysAgoIso(1, 9, 10)
    );

    const seedTxs = [
      {
        receipt: 'MK-2026-0001',
        party: 'Suresh Traders',
        commodity: 'Aloo',
        type: 'purchase',
        direction: 'in',
        qty: 300,
        unit: 'kg',
        rate: 22,
        total: 6600,
        paid: 3000,
        remaining: 3600,
        mode: 'partial',
        source: 'voice',
        lot: 'LOT-ALOO-101',
        vehicle: 'UP-80-BT-4521',
        transcript: 'Suresh Traders se 300 kilo aloo kharida 22 rupaye kilo, 3000 cash diya',
        date: daysAgoIso(18, 8, 30), // Older than 15 days -> shows up in Ageing >15 days!
      },
      {
        receipt: 'MK-2026-0002',
        party: 'Ramesh Kumar',
        commodity: 'Aloo',
        type: 'sale',
        direction: 'out',
        qty: 120,
        unit: 'kg',
        rate: 26,
        total: 3120,
        paid: 1500,
        remaining: 1620,
        mode: 'partial',
        source: 'voice',
        lot: 'LOT-ALOO-101',
        vehicle: '',
        transcript: 'Ramesh ko 120 kilo aloo diye 26 rupaye kilo, 1500 jama kiye',
        date: daysAgoIso(12, 9, 45), // 8-15 days overdue
      },
      {
        receipt: 'MK-2026-0003',
        party: 'Gupta Commission Agent',
        commodity: 'Gehun',
        type: 'purchase',
        direction: 'in',
        qty: 500,
        unit: 'kg',
        rate: 26,
        total: 13000,
        paid: 8000,
        remaining: 5000,
        mode: 'partial',
        source: 'text',
        lot: '',
        vehicle: '',
        transcript: 'Gupta Commission Agent se 5 quintal gehun kharida 26 rupaye kilo',
        date: daysAgoIso(2, 11, 10),
      },
      {
        receipt: 'MK-2026-0004',
        party: 'Rajesh Agro',
        commodity: 'Pyaz',
        type: 'sale',
        direction: 'out',
        qty: 150,
        unit: 'kg',
        rate: 35,
        total: 5250,
        paid: 5250,
        remaining: 0,
        mode: 'cash',
        source: 'voice',
        lot: 'LOT-PYAZ-204',
        vehicle: '',
        transcript: 'Rajesh Agro ko 150 kilo pyaz diya 35 rupaye kilo cash',
        date: daysAgoIso(1, 10, 20),
      },
      {
        receipt: 'MK-2026-0005',
        party: 'Mohan Lal',
        commodity: 'Chawal',
        type: 'sale',
        direction: 'out',
        qty: 80,
        unit: 'kg',
        rate: 56,
        total: 4480,
        paid: 2000,
        remaining: 2480,
        mode: 'partial',
        source: 'voice',
        lot: '',
        vehicle: '',
        transcript: 'Mohan Lal ko 80 kilo chawal diya 56 rupaye kilo, 2000 mile',
        date: daysAgoIso(9, 15, 40),
      },
      {
        receipt: 'MK-2026-0006',
        party: 'Suresh Traders',
        commodity: 'Pyaz',
        type: 'purchase',
        direction: 'in',
        qty: 200,
        unit: 'kg',
        rate: 31,
        total: 6200,
        paid: 6200,
        remaining: 0,
        mode: 'cash',
        source: 'text',
        lot: 'LOT-PYAZ-204',
        vehicle: 'MP-09-HG-8812',
        transcript: 'Suresh se 200 kilo pyaz kharida 31 rupaye kilo cash',
        date: daysAgoIso(0, 7, 45),
      },
      {
        receipt: 'MK-2026-0007',
        party: 'Rajesh Agro',
        commodity: 'Tamatar',
        type: 'sale',
        direction: 'out',
        qty: 40,
        unit: 'kg',
        rate: 42,
        total: 1680,
        paid: 0,
        remaining: 1680,
        mode: 'credit',
        source: 'voice',
        lot: 'LOT-TOM-309',
        vehicle: '',
        transcript: 'Rajesh Agro ko 40 kilo tamatar diye 42 rupaye kilo udhaar',
        date: daysAgoIso(0, 9, 10),
      },
    ];

    for (const tx of seedTxs) {
      const partyId = partyIds[tx.party];
      const commodityId = commodityIds[tx.commodity];

      const txRes = db.run(
        `INSERT INTO transactions (
          receipt_number, business_id, party_id, commodity_id, type, direction,
          quantity, unit, normalized_qty, rate, rate_unit, subtotal_amount, total_amount, paid_amount, remaining_amount,
          payment_mode, source, original_transcript, lot_number, vehicle_number, notes, status, transaction_date, created_at, updated_at
        ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'kg', ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'confirmed', ?, ?, ?)`,
        tx.receipt,
        partyId,
        commodityId,
        tx.type,
        tx.direction,
        tx.qty,
        tx.unit,
        tx.qty,
        tx.rate,
        tx.total,
        tx.total,
        tx.paid,
        tx.remaining,
        tx.mode,
        tx.source,
        tx.transcript,
        tx.lot,
        tx.vehicle,
        tx.date,
        tx.date,
        tx.date
      );
      const txId = Number(txRes.lastInsertRowid);

      db.run(
        `INSERT INTO transaction_items (transaction_id, commodity_id, quantity, unit, normalized_qty, rate, rate_unit, line_total, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'kg', ?, ?)`,
        txId,
        commodityId,
        tx.qty,
        tx.unit,
        tx.qty,
        tx.rate,
        tx.total,
        tx.date
      );

      if (tx.paid > 0) {
        db.run(
          `INSERT INTO payments (business_id, transaction_id, party_id, direction, amount, mode, notes, payment_date, created_at)
           VALUES (1, ?, ?, ?, ?, 'cash', 'Seed payment', ?, ?)`,
          txId,
          partyId,
          tx.type === 'sale' ? 'received' : 'made',
          tx.paid,
          tx.date,
          tx.date
        );
      }

      const balanceDelta = tx.type === 'sale' ? tx.remaining : -tx.remaining;
      if (balanceDelta !== 0) {
        db.run('UPDATE parties SET net_balance = net_balance + ?, updated_at = ? WHERE id = ?', balanceDelta, tx.date, partyId);
      }

      const commodityRow = db.get('SELECT stock_qty FROM commodities WHERE id = ?', commodityId);
      const signedQty = tx.type === 'sale' ? -tx.qty : tx.qty;
      db.run(
        `INSERT INTO inventory_movements (business_id, commodity_id, transaction_id, movement_type, qty_change, unit, stock_before, stock_after, notes, created_at)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, 'Initial mandi seed record', ?)`,
        commodityId,
        txId,
        tx.type,
        signedQty,
        tx.unit,
        Math.max(0, commodityRow.stock_qty - signedQty),
        commodityRow.stock_qty,
        tx.date
      );
    }

    // Seed standalone payment received from Ramesh Kumar
    const payDate = daysAgoIso(0, 8, 20);
    const rameshId = partyIds['Ramesh Kumar'];
    const payTxRes = db.run(
      `INSERT INTO transactions (
        receipt_number, business_id, party_id, commodity_id, type, direction,
        quantity, unit, normalized_qty, rate, rate_unit, subtotal_amount, total_amount, paid_amount, remaining_amount,
        payment_mode, source, original_transcript, notes, status, transaction_date, created_at, updated_at
      ) VALUES ('MK-2026-0008', 1, ?, NULL, 'payment_received', 'in', 0, 'na', 0, 0, 'na', 1000, 1000, 1000, 0, 'cash', 'voice', 'Ramesh ne 1000 rupaye jama karwaye', 'Account payment', 'confirmed', ?, ?, ?)`,
      rameshId,
      payDate,
      payDate,
      payDate
    );
    db.run(
      `INSERT INTO payments (business_id, transaction_id, party_id, direction, amount, mode, notes, payment_date, created_at)
       VALUES (1, ?, ?, 'received', 1000, 'cash', 'Account payment', ?, ?)`,
      Number(payTxRes.lastInsertRowid),
      rameshId,
      payDate,
      payDate
    );
    db.run('UPDATE parties SET net_balance = net_balance - 1000, updated_at = ? WHERE id = ?', payDate, rameshId);

    db.run(
      `INSERT INTO audit_logs (business_id, entity_type, entity_id, action, actor, source, summary, details)
       VALUES (1, 'system', NULL, 'seed_initialized', 'system', 'system', 'Initialized Mandi Khata demonstration data', ?)`,
      JSON.stringify({ parties: parties.length, commodities: commodities.length, transactions: seedTxs.length + 1 })
    );
  });

  return { seeded: true };
}
