import crypto from 'node:crypto';
import { calculateLineTotal } from '../parser/unitParser.js';
import { AppError, formatINR } from '../utils/errors.js';

function getSetting(db, key, fallback = null) {
  const row = db.get('SELECT value FROM app_settings WHERE key = ?', key);
  return row ? row.value : fallback;
}

export function getActiveOperatorRole(db) {
  return getSetting(db, 'active_operator_role', 'owner');
}

export function assertOwnerRole(db, actionLabel = 'perform this action') {
  const role = getActiveOperatorRole(db);
  if (role !== 'owner') {
    throw new AppError(
      403,
      'OWNER_ROLE_REQUIRED',
      `Munim role cannot ${actionLabel}. Switch to Owner mode in Settings/Header to continue.`
    );
  }
}

function generateReceiptNumber(db, suffix = '') {
  const year = new Date().getFullYear();
  const row = db.get('SELECT COUNT(*) AS cnt FROM transactions');
  const seq = String((row?.cnt || 0) + 1).padStart(4, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `MK-${year}-${seq}-${rand}${suffix}`;
}

function nowSqlite() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function round2(val) {
  return Math.round(Number(val || 0) * 100) / 100;
}

export function computeMandiCharges(db, {
  subtotalAmount,
  quantity = 0,
  unit = 'kg',
  applyMandiCharges = false,
  arhatPct = null,
  hamaliAmount = null,
  tulaiAmount = null,
  bardanAmount = null,
  apmcCessPct = null,
  peshgiDeducted = 0,
  isFarmerPatti = false,
}) {
  const defaultEnabled = getSetting(db, 'enable_mandi_charges_by_default', 'false') === 'true';
  const hasExplicitCharge =
    arhatPct !== null ||
    hamaliAmount !== null ||
    tulaiAmount !== null ||
    bardanAmount !== null ||
    apmcCessPct !== null ||
    Number(peshgiDeducted || 0) > 0;

  if (!applyMandiCharges && !isFarmerPatti && !hasExplicitCharge && !defaultEnabled) {
    return {
      subtotalAmount: round2(subtotalAmount),
      arhatPct: 0,
      arhatAmount: 0,
      hamaliAmount: 0,
      tulaiAmount: 0,
      bardanAmount: 0,
      apmcCessPct: 0,
      apmcCessAmount: 0,
      peshgiDeducted: 0,
      totalCharges: 0,
      netTotal: round2(subtotalAmount),
    };
  }

  const effArhatPct = arhatPct !== null && arhatPct !== undefined ? Number(arhatPct) : Number(getSetting(db, 'default_arhat_pct', '2'));
  const effApmcPct = apmcCessPct !== null && apmcCessPct !== undefined ? Number(apmcCessPct) : Number(getSetting(db, 'default_apmc_cess_pct', '1'));
  const perBoriHamali = Number(getSetting(db, 'default_hamali_per_bori', '10'));
  const defaultHamali = unit === 'bori' ? Number(quantity || 0) * perBoriHamali : perBoriHamali;

  const arhatAmt = round2((subtotalAmount * effArhatPct) / 100);
  const apmcAmt = round2((subtotalAmount * effApmcPct) / 100);
  const hamaliAmt = round2(hamaliAmount !== null && hamaliAmount !== undefined ? Number(hamaliAmount) : defaultHamali);
  const tulaiAmt = round2(tulaiAmount !== null && tulaiAmount !== undefined ? Number(tulaiAmount) : Number(getSetting(db, 'default_tulai_fee', '20')));
  const bardanAmt = round2(bardanAmount !== null && bardanAmount !== undefined ? Number(bardanAmount) : Number(getSetting(db, 'default_bardan_fee', '0')));
  const peshgiAmt = round2(peshgiDeducted || 0);

  const totalCharges = round2(arhatAmt + hamaliAmt + tulaiAmt + bardanAmt + apmcAmt);
  const netTotal = isFarmerPatti
    ? Math.max(0, round2(subtotalAmount - totalCharges - peshgiAmt))
    : round2(subtotalAmount + totalCharges);

  return {
    subtotalAmount: round2(subtotalAmount),
    arhatPct: effArhatPct,
    arhatAmount: arhatAmt,
    hamaliAmount: hamaliAmt,
    tulaiAmount: tulaiAmt,
    bardanAmount: bardanAmt,
    apmcCessPct: effApmcPct,
    apmcCessAmount: apmcAmt,
    peshgiDeducted: peshgiAmt,
    totalCharges,
    netTotal,
  };
}

export function commitTransaction(db, input) {
  const {
    type,
    partyId = null,
    commodityId = null,
    quantity = 0,
    unit = 'kg',
    rate = 0,
    rateUnit = null,
    paidAmount = null,
    paymentMode = null,
    amount = null,
    source = 'text',
    originalTranscript = '',
    notes = '',
    idempotencyKey = null,
    draftId = null,
    applyMandiCharges = false,
    arhatPct = null,
    hamaliAmount = null,
    tulaiAmount = null,
    bardanAmount = null,
    apmcCessPct = null,
    peshgiDeducted = 0,
    lotNumber = '',
    vehicleNumber = '',
    driverName = '',
    cratesIssued = 0,
    cratesReturned = 0,
  } = input;

  const allowedTypes = ['sale', 'purchase', 'payment_received', 'payment_made', 'stock_received', 'farmer_patti'];
  if (!allowedTypes.includes(type)) {
    throw new AppError(400, 'INVALID_TYPE', `Unsupported transaction type: ${type}`);
  }

  return db.transaction(() => {
    if (idempotencyKey) {
      const existing = db.get('SELECT * FROM transactions WHERE idempotency_key = ?', idempotencyKey);
      if (existing) {
        return { duplicate: true, transaction: getTransactionById(db, existing.id) };
      }
    }

    if (draftId) {
      const draft = db.get('SELECT * FROM pending_drafts WHERE id = ?', draftId);
      if (draft && draft.status === 'committed') {
        throw new AppError(409, 'DUPLICATE_DRAFT', 'This pending transaction has already been confirmed and saved.');
      }
      if (draft && draft.status === 'cancelled') {
        throw new AppError(409, 'CANCELLED_DRAFT', 'This pending transaction was cancelled.');
      }
    }

    const timestamp = nowSqlite();
    const allowNegativeStock = getSetting(db, 'allow_negative_stock', 'false') === 'true';
    const operatorRole = getActiveOperatorRole(db);

    let party = null;
    if (type !== 'stock_received') {
      if (!partyId) {
        throw new AppError(400, 'MISSING_PARTY', 'Party is required for this transaction.');
      }
      party = db.get('SELECT * FROM parties WHERE id = ? AND is_active = 1', Number(partyId));
      if (!party) {
        throw new AppError(404, 'PARTY_NOT_FOUND', 'Selected party was not found.');
      }
    } else if (partyId) {
      party = db.get('SELECT * FROM parties WHERE id = ? AND is_active = 1', Number(partyId));
    }

    // Payment-only transactions
    if (type === 'payment_received' || type === 'payment_made') {
      const payAmt = Number(amount ?? paidAmount);
      if (!Number.isFinite(payAmt) || payAmt <= 0) {
        throw new AppError(400, 'INVALID_AMOUNT', 'Payment amount must be greater than zero.');
      }

      const roundedAmt = round2(payAmt);
      const receiptNumber = generateReceiptNumber(db);
      const direction = type === 'payment_received' ? 'in' : 'out';

      const txRes = db.run(
        `INSERT INTO transactions (
          receipt_number, business_id, party_id, commodity_id, type, direction,
          quantity, unit, normalized_qty, rate, rate_unit, subtotal_amount, total_amount, paid_amount, remaining_amount,
          payment_mode, source, original_transcript, notes, created_by_role, status, idempotency_key, transaction_date, created_at, updated_at
        ) VALUES (?, 1, ?, NULL, ?, ?, 0, 'na', 0, 0, 'na', ?, ?, ?, 0, 'cash', ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?)`,
        receiptNumber,
        party.id,
        type,
        direction,
        roundedAmt,
        roundedAmt,
        roundedAmt,
        source,
        originalTranscript,
        notes,
        operatorRole,
        idempotencyKey,
        timestamp,
        timestamp,
        timestamp
      );
      const txId = Number(txRes.lastInsertRowid);

      db.run(
        `INSERT INTO payments (business_id, transaction_id, party_id, direction, amount, mode, notes, payment_date, created_at)
         VALUES (1, ?, ?, ?, ?, 'cash', ?, ?, ?)`,
        txId,
        party.id,
        type === 'payment_received' ? 'received' : 'made',
        roundedAmt,
        notes || originalTranscript || 'Payment entry',
        timestamp,
        timestamp
      );

      const balanceDelta = type === 'payment_received' ? -roundedAmt : roundedAmt;
      db.run('UPDATE parties SET net_balance = ROUND(net_balance + ?, 2), updated_at = ? WHERE id = ?', balanceDelta, timestamp, party.id);

      if (draftId) {
        db.run("UPDATE pending_drafts SET status = 'committed', updated_at = ? WHERE id = ?", timestamp, draftId);
      }

      db.run(
        `INSERT INTO audit_logs (business_id, entity_type, entity_id, action, actor, source, summary, details, created_at)
         VALUES (1, 'transaction', ?, 'confirmed', ?, ?, ?, ?, ?)`,
        txId,
        operatorRole,
        source,
        `${type === 'payment_received' ? 'Payment received from' : 'Payment made to'} ${party.name}: ${formatINR(roundedAmt)}`,
        JSON.stringify({ receiptNumber, partyId: party.id, amount: roundedAmt, balanceDelta }),
        timestamp
      );

      return { duplicate: false, transaction: getTransactionById(db, txId) };
    }

    // Goods transactions (sale, purchase, stock_received, farmer_patti)
    if (!commodityId) {
      throw new AppError(400, 'MISSING_COMMODITY', 'Commodity is required.');
    }
    const commodity = db.get('SELECT * FROM commodities WHERE id = ? AND is_active = 1', Number(commodityId));
    if (!commodity) {
      throw new AppError(404, 'COMMODITY_NOT_FOUND', 'Selected commodity was not found.');
    }

    const effectiveRate =
      rate !== null && rate !== undefined
        ? Number(rate)
        : type === 'stock_received'
          ? Number(commodity.avg_rate || 0)
          : NaN;
    if (!Number.isFinite(effectiveRate) || effectiveRate < 0 || (type !== 'stock_received' && effectiveRate <= 0)) {
      throw new AppError(400, 'INVALID_RATE', 'A valid positive rate is required for sales, purchases, and pattis.');
    }

    const calc = calculateLineTotal({
      quantity: Number(quantity),
      unit,
      rate: effectiveRate,
      rateUnit: rateUnit || unit,
      commodity,
    });
    if (!calc.ok) {
      throw new AppError(400, calc.reason.toUpperCase(), calc.message);
    }

    if (type === 'sale' && !allowNegativeStock && commodity.stock_qty < calc.normalizedQty) {
      throw new AppError(
        400,
        'INSUFFICIENT_STOCK',
        `Insufficient stock for ${commodity.name}: available ${commodity.stock_qty} ${commodity.base_unit}, requested ${calc.normalizedQty} ${commodity.base_unit}.`
      );
    }

    const charges = computeMandiCharges(db, {
      subtotalAmount: calc.totalAmount,
      quantity: Number(quantity),
      unit: calc.unit,
      applyMandiCharges,
      arhatPct,
      hamaliAmount,
      tulaiAmount,
      bardanAmount,
      apmcCessPct,
      peshgiDeducted,
      isFarmerPatti: type === 'farmer_patti',
    });

    const totalAmount = charges.netTotal;
    let resolvedPaid = 0;
    if (paymentMode === 'cash' && (paidAmount === null || paidAmount === undefined)) {
      resolvedPaid = totalAmount;
    } else if (paidAmount !== null && paidAmount !== undefined) {
      resolvedPaid = Math.max(0, Math.min(Number(paidAmount), totalAmount));
    }
    resolvedPaid = round2(resolvedPaid);

    const remainingAmount = Math.max(0, round2(totalAmount - resolvedPaid));
    const resolvedMode =
      type === 'stock_received'
        ? 'na'
        : resolvedPaid >= totalAmount && totalAmount > 0
          ? 'cash'
          : resolvedPaid > 0
            ? 'partial'
            : 'credit';

    const direction = type === 'sale' ? 'out' : 'in';
    const receiptNumber = generateReceiptNumber(db);
    const cleanLot = String(lotNumber || '').trim();
    const cleanVehicle = String(vehicleNumber || '').trim();

    const txRes = db.run(
      `INSERT INTO transactions (
        receipt_number, business_id, party_id, commodity_id, type, direction,
        quantity, unit, normalized_qty, rate, rate_unit,
        subtotal_amount, arhat_pct, arhat_amount, hamali_amount, tulai_amount, bardan_amount,
        apmc_cess_pct, apmc_cess_amount, peshgi_deducted, total_charges,
        total_amount, paid_amount, remaining_amount,
        payment_mode, source, original_transcript, lot_number, vehicle_number, notes, created_by_role,
        status, idempotency_key, transaction_date, created_at, updated_at
      ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?)`,
      receiptNumber,
      party?.id || null,
      commodity.id,
      type,
      direction,
      Number(quantity),
      calc.unit,
      calc.normalizedQty,
      effectiveRate,
      calc.rateUnit,
      charges.subtotalAmount,
      charges.arhatPct,
      charges.arhatAmount,
      charges.hamaliAmount,
      charges.tulaiAmount,
      charges.bardanAmount,
      charges.apmcCessPct,
      charges.apmcCessAmount,
      charges.peshgiDeducted,
      charges.totalCharges,
      totalAmount,
      resolvedPaid,
      remainingAmount,
      resolvedMode,
      source,
      originalTranscript,
      cleanLot,
      cleanVehicle,
      notes,
      operatorRole,
      idempotencyKey,
      timestamp,
      timestamp,
      timestamp
    );
    const txId = Number(txRes.lastInsertRowid);

    db.run(
      `INSERT INTO transaction_items (transaction_id, commodity_id, quantity, unit, normalized_qty, rate, rate_unit, line_total, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      txId,
      commodity.id,
      Number(quantity),
      calc.unit,
      calc.normalizedQty,
      effectiveRate,
      calc.rateUnit,
      charges.subtotalAmount,
      timestamp
    );

    // Update inventory atomically
    const stockBefore = Number(commodity.stock_qty);
    const qtyDelta = type === 'sale' ? -calc.normalizedQty : calc.normalizedQty;
    const stockAfter = Math.round((stockBefore + qtyDelta) * 1000) / 1000;

    let newAvgRate = Number(commodity.avg_rate);
    if ((type === 'purchase' || type === 'stock_received' || type === 'farmer_patti') && calc.effectiveRatePerBase > 0) {
      const denom = Math.max(0, stockBefore) + calc.normalizedQty;
      if (denom > 0) {
        newAvgRate = round2((Math.max(0, stockBefore) * newAvgRate + charges.subtotalAmount) / denom);
      }
    }

    db.run('UPDATE commodities SET stock_qty = ?, avg_rate = ?, updated_at = ? WHERE id = ?', stockAfter, newAvgRate, timestamp, commodity.id);

    db.run(
      `INSERT INTO inventory_movements (business_id, commodity_id, transaction_id, movement_type, qty_change, unit, stock_before, stock_after, notes, created_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      commodity.id,
      txId,
      type,
      qtyDelta,
      commodity.base_unit,
      stockBefore,
      stockAfter,
      party ? `${type.replace('_', ' ')} (${party.name})${cleanLot ? ` • ${cleanLot}` : ''}` : 'Direct stock received',
      timestamp
    );

    // Lot / Vehicle tracking sync
    if (type !== 'sale' && (cleanLot || cleanVehicle)) {
      const lotIdName = cleanLot || `LOT-${commodity.name.toUpperCase().slice(0, 3)}-${txId}`;
      const existingLot = db.get('SELECT * FROM lots WHERE lot_number = ?', lotIdName);
      if (existingLot) {
        const nextRem = Math.round((existingLot.remaining_qty + calc.normalizedQty) * 1000) / 1000;
        db.run(
          "UPDATE lots SET remaining_qty = ?, initial_qty = initial_qty + ?, status = 'active' WHERE id = ?",
          nextRem,
          calc.normalizedQty,
          existingLot.id
        );
      } else {
        db.run(
          `INSERT INTO lots (business_id, lot_number, commodity_id, supplier_party_id, vehicle_number, driver_name, initial_qty, remaining_qty, rate, arrival_date, notes)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          lotIdName,
          commodity.id,
          party?.id || null,
          cleanVehicle,
          String(driverName || '').trim(),
          calc.normalizedQty,
          calc.normalizedQty,
          calc.effectiveRatePerBase,
          timestamp,
          notes || ''
        );
      }
    } else if (type === 'sale' && cleanLot) {
      const lotRow = db.get('SELECT * FROM lots WHERE lot_number = ? AND commodity_id = ?', cleanLot, commodity.id);
      if (lotRow) {
        const nextRem = Math.max(0, Math.round((lotRow.remaining_qty - calc.normalizedQty) * 1000) / 1000);
        db.run('UPDATE lots SET remaining_qty = ?, status = ? WHERE id = ?', nextRem, nextRem <= 0 ? 'exhausted' : 'active', lotRow.id);
      }
    }

    // Update party ledger & payment record
    if (party) {
      if (resolvedPaid > 0) {
        db.run(
          `INSERT INTO payments (business_id, transaction_id, party_id, direction, amount, mode, notes, payment_date, created_at)
           VALUES (1, ?, ?, ?, ?, 'cash', ?, ?, ?)`,
          txId,
          party.id,
          type === 'sale' ? 'received' : 'made',
          resolvedPaid,
          `With ${receiptNumber}`,
          timestamp,
          timestamp
        );
      }

      const balanceDelta = type === 'sale' ? remainingAmount : -remainingAmount;
      if (balanceDelta !== 0) {
        db.run('UPDATE parties SET net_balance = ROUND(net_balance + ?, 2), updated_at = ? WHERE id = ?', balanceDelta, timestamp, party.id);
      }

      if (Number(cratesIssued) > 0) {
        recordContainerMovementInternal(db, {
          partyId: party.id,
          transactionId: txId,
          containerType: 'crate',
          direction: 'issued',
          qty: Number(cratesIssued),
          notes: `Issued with ${receiptNumber}`,
          timestamp,
        });
      }
      if (Number(cratesReturned) > 0) {
        recordContainerMovementInternal(db, {
          partyId: party.id,
          transactionId: txId,
          containerType: 'crate',
          direction: 'returned',
          qty: Number(cratesReturned),
          notes: `Returned with ${receiptNumber}`,
          timestamp,
        });
      }
    }

    if (draftId) {
      db.run("UPDATE pending_drafts SET status = 'committed', updated_at = ? WHERE id = ?", timestamp, draftId);
    }

    db.run(
      `INSERT INTO audit_logs (business_id, entity_type, entity_id, action, actor, source, summary, details, created_at)
       VALUES (1, 'transaction', ?, 'confirmed', ?, ?, ?, ?, ?)`,
      txId,
      operatorRole,
      source,
      `${type.toUpperCase()} ${receiptNumber}: ${quantity} ${calc.unit} ${commodity.name}${party ? ` (${party.name})` : ''} = ${formatINR(totalAmount)}`,
      JSON.stringify({ receiptNumber, stockBefore, stockAfter, totalAmount, totalCharges: charges.totalCharges, paidAmount: resolvedPaid, remainingAmount }),
      timestamp
    );

    return { duplicate: false, transaction: getTransactionById(db, txId) };
  });
}

function recordContainerMovementInternal(db, { partyId, transactionId = null, containerType, direction, qty, notes = '', timestamp = nowSqlite() }) {
  const intQty = Math.round(Number(qty));
  if (!['crate', 'bori'].includes(containerType)) {
    throw new AppError(400, 'INVALID_CONTAINER', 'Container type must be crate or bori.');
  }
  if (!['issued', 'returned'].includes(direction)) {
    throw new AppError(400, 'INVALID_DIRECTION', 'Direction must be issued or returned.');
  }
  if (!Number.isFinite(intQty) || intQty <= 0) {
    throw new AppError(400, 'INVALID_QTY', 'Container quantity must be a positive integer.');
  }

  const party = db.get('SELECT * FROM parties WHERE id = ? AND is_active = 1', Number(partyId));
  if (!party) throw new AppError(404, 'PARTY_NOT_FOUND', 'Party not found.');

  const delta = direction === 'issued' ? intQty : -intQty;
  const col = containerType === 'crate' ? 'crates_balance' : 'boris_balance';
  db.run(`UPDATE parties SET ${col} = ${col} + ?, updated_at = ? WHERE id = ?`, delta, timestamp, party.id);

  const res = db.run(
    `INSERT INTO container_movements (business_id, party_id, transaction_id, container_type, direction, qty, notes, created_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?)`,
    party.id,
    transactionId,
    containerType,
    direction,
    intQty,
    notes,
    timestamp
  );

  return db.get('SELECT * FROM container_movements WHERE id = ?', Number(res.lastInsertRowid));
}

export function recordContainerMovement(db, input) {
  return db.transaction(() => {
    const timestamp = nowSqlite();
    const movement = recordContainerMovementInternal(db, { ...input, timestamp });
    const party = db.get('SELECT id, name, crates_balance, boris_balance FROM parties WHERE id = ?', Number(input.partyId));
    db.run(
      `INSERT INTO audit_logs (business_id, entity_type, entity_id, action, actor, source, summary, details, created_at)
       VALUES (1, 'container', ?, ?, ?, ?, ?, ?, ?)`,
      movement.id,
      `container_${input.direction}`,
      getActiveOperatorRole(db),
      input.source || 'manual',
      `${party.name}: ${input.qty} ${input.containerType}(s) ${input.direction}`,
      JSON.stringify({ partyId: party.id, ...movement }),
      timestamp
    );
    return { movement, party };
  });
}

export function recordWastage(db, commodityId, { qty, movementType = 'wastage', lotNumber = '', notes = 'Wastage / shrinkage recorded' }) {
  const numQty = Number(qty);
  if (!Number.isFinite(numQty) || numQty <= 0) {
    throw new AppError(400, 'INVALID_QTY', 'Wastage quantity must be greater than zero.');
  }
  if (!['wastage', 'moisture_cut'].includes(movementType)) {
    throw new AppError(400, 'INVALID_MOVEMENT_TYPE', 'Movement type must be wastage or moisture_cut.');
  }

  return db.transaction(() => {
    const commodity = db.get('SELECT * FROM commodities WHERE id = ? AND is_active = 1', Number(commodityId));
    if (!commodity) throw new AppError(404, 'COMMODITY_NOT_FOUND', 'Commodity not found.');
    if (commodity.stock_qty < numQty) {
      throw new AppError(400, 'INSUFFICIENT_STOCK', `Wastage (${numQty}) cannot exceed available stock (${commodity.stock_qty}).`);
    }

    const timestamp = nowSqlite();
    const before = Number(commodity.stock_qty);
    const after = Math.round((before - numQty) * 1000) / 1000;

    db.run('UPDATE commodities SET stock_qty = ?, updated_at = ? WHERE id = ?', after, timestamp, commodity.id);
    db.run(
      `INSERT INTO inventory_movements (business_id, commodity_id, movement_type, qty_change, unit, stock_before, stock_after, notes, created_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`,
      commodity.id,
      movementType,
      -numQty,
      commodity.base_unit,
      before,
      after,
      lotNumber ? `[${lotNumber}] ${notes}` : notes,
      timestamp
    );

    if (lotNumber) {
      const lot = db.get('SELECT * FROM lots WHERE lot_number = ? AND commodity_id = ?', lotNumber, commodity.id);
      if (lot) {
        const nextRem = Math.max(0, Math.round((lot.remaining_qty - numQty) * 1000) / 1000);
        const nextWaste = Math.round((lot.wastage_qty + numQty) * 1000) / 1000;
        db.run(
          'UPDATE lots SET remaining_qty = ?, wastage_qty = ?, status = ? WHERE id = ?',
          nextRem,
          nextWaste,
          nextRem <= 0 ? 'exhausted' : 'active',
          lot.id
        );
      }
    }

    db.run(
      `INSERT INTO audit_logs (business_id, entity_type, entity_id, action, actor, source, summary, details, created_at)
       VALUES (1, 'commodity', ?, ?, ?, 'manual', ?, ?, ?)`,
      commodity.id,
      movementType,
      getActiveOperatorRole(db),
      `Recorded ${numQty} ${commodity.base_unit} ${movementType} for ${commodity.name}`,
      JSON.stringify({ before, after, qty: numQty, lotNumber, notes }),
      timestamp
    );

    return db.get('SELECT *, ROUND(stock_qty * avg_rate, 2) AS stock_value FROM commodities WHERE id = ?', commodity.id);
  });
}

export function reverseTransaction(db, transactionId, { reason = 'Trader requested undo', source = 'text' } = {}) {
  assertOwnerRole(db, 'reverse or undo a transaction');

  return db.transaction(() => {
    const orig = db.get('SELECT * FROM transactions WHERE id = ?', Number(transactionId));
    if (!orig) throw new AppError(404, 'TX_NOT_FOUND', 'Transaction not found.');
    if (orig.type === 'reversal') throw new AppError(400, 'CANNOT_REVERSE_REVERSAL', 'A reversal record cannot be reversed again.');
    if (orig.status === 'reversed') throw new AppError(409, 'ALREADY_REVERSED', `Transaction ${orig.receipt_number} is already reversed.`);

    const timestamp = nowSqlite();
    const allowNegativeStock = getSetting(db, 'allow_negative_stock', 'false') === 'true';

    if (orig.commodity_id && orig.normalized_qty > 0) {
      const commodity = db.get('SELECT * FROM commodities WHERE id = ?', orig.commodity_id);
      if (commodity) {
        const reverseQtyDelta = orig.type === 'sale' ? orig.normalized_qty : -orig.normalized_qty;
        const stockBefore = Number(commodity.stock_qty);
        const stockAfter = Math.round((stockBefore + reverseQtyDelta) * 1000) / 1000;

        if (!allowNegativeStock && stockAfter < 0) {
          throw new AppError(400, 'INSUFFICIENT_STOCK_FOR_REVERSAL', `Cannot reverse ${orig.receipt_number}: reversing would reduce ${commodity.name} stock below zero.`);
        }

        db.run('UPDATE commodities SET stock_qty = ?, updated_at = ? WHERE id = ?', stockAfter, timestamp, commodity.id);
        db.run(
          `INSERT INTO inventory_movements (business_id, commodity_id, transaction_id, movement_type, qty_change, unit, stock_before, stock_after, notes, created_at)
           VALUES (1, ?, ?, 'reversal', ?, ?, ?, ?, ?, ?)`,
          commodity.id,
          orig.id,
          reverseQtyDelta,
          commodity.base_unit,
          stockBefore,
          stockAfter,
          `Reversal of ${orig.receipt_number}: ${reason}`,
          timestamp
        );
      }
    }

    if (orig.party_id) {
      let reverseBalanceDelta = 0;
      if (orig.type === 'sale') reverseBalanceDelta = -orig.remaining_amount;
      else if (orig.type === 'purchase' || orig.type === 'farmer_patti') reverseBalanceDelta = orig.remaining_amount;
      else if (orig.type === 'payment_received') reverseBalanceDelta = orig.total_amount;
      else if (orig.type === 'payment_made') reverseBalanceDelta = -orig.total_amount;

      if (reverseBalanceDelta !== 0) {
        db.run('UPDATE parties SET net_balance = ROUND(net_balance + ?, 2), updated_at = ? WHERE id = ?', reverseBalanceDelta, timestamp, orig.party_id);
      }
    }

    if (orig.lot_number && orig.commodity_id && orig.normalized_qty > 0) {
      const lotRow = db.get('SELECT * FROM lots WHERE lot_number = ? AND commodity_id = ?', orig.lot_number, orig.commodity_id);
      if (lotRow) {
        const lotDelta = orig.type === 'sale' ? orig.normalized_qty : -orig.normalized_qty;
        const nextRem = Math.max(0, Math.round((lotRow.remaining_qty + lotDelta) * 1000) / 1000);
        db.run('UPDATE lots SET remaining_qty = ?, status = ? WHERE id = ?', nextRem, nextRem <= 0 ? 'exhausted' : 'active', lotRow.id);
      }
    }

    const linkedContainers = db.all('SELECT * FROM container_movements WHERE transaction_id = ?', orig.id);
    for (const cm of linkedContainers) {
      const reverseDir = cm.direction === 'issued' ? 'returned' : 'issued';
      recordContainerMovementInternal(db, {
        partyId: cm.party_id,
        transactionId: orig.id,
        containerType: cm.container_type,
        direction: reverseDir,
        qty: cm.qty,
        notes: `Reversal of ${orig.receipt_number}`,
        timestamp,
      });
    }

    db.run("UPDATE transactions SET status = 'reversed', updated_at = ? WHERE id = ?", timestamp, orig.id);
    db.run("UPDATE payments SET status = 'reversed' WHERE transaction_id = ?", orig.id);

    const revReceipt = `${orig.receipt_number}-REV`;
    const revRes = db.run(
      `INSERT INTO transactions (
        receipt_number, business_id, party_id, commodity_id, type, direction,
        quantity, unit, normalized_qty, rate, rate_unit, subtotal_amount, total_amount, paid_amount, remaining_amount,
        payment_mode, source, original_transcript, notes, status, reversal_of_id, transaction_date, created_at, updated_at
      ) VALUES (?, 1, ?, ?, 'reversal', 'neutral', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'na', ?, ?, ?, 'confirmed', ?, ?, ?, ?)`,
      revReceipt,
      orig.party_id,
      orig.commodity_id,
      orig.quantity,
      orig.unit,
      orig.normalized_qty,
      orig.rate,
      orig.rate_unit,
      orig.subtotal_amount || orig.total_amount,
      orig.total_amount,
      orig.paid_amount,
      orig.remaining_amount,
      source,
      reason,
      `Reversal of ${orig.receipt_number}`,
      orig.id,
      timestamp,
      timestamp,
      timestamp
    );
    const revId = Number(revRes.lastInsertRowid);

    db.run(
      `INSERT INTO audit_logs (business_id, entity_type, entity_id, action, actor, source, summary, details, created_at)
       VALUES (1, 'transaction', ?, 'reversed', 'owner', ?, ?, ?, ?)`,
      orig.id,
      source,
      `Reversed ${orig.receipt_number} (${orig.type}) -> ${revReceipt}`,
      JSON.stringify({ originalId: orig.id, reversalId: revId, reason }),
      timestamp
    );

    return {
      reversedTransaction: getTransactionById(db, orig.id),
      reversalRecord: getTransactionById(db, revId),
    };
  });
}

export function getTransactionById(db, id) {
  return db.get(
    `SELECT t.*,
            p.name AS party_name, p.whatsapp_number AS party_whatsapp, p.net_balance AS party_net_balance,
            p.crates_balance AS party_crates_balance, p.boris_balance AS party_boris_balance,
            c.name AS commodity_name, c.hindi_name AS commodity_hindi_name, c.base_unit AS commodity_base_unit
     FROM transactions t
     LEFT JOIN parties p ON t.party_id = p.id
     LEFT JOIN commodities c ON t.commodity_id = c.id
     WHERE t.id = ?`,
    Number(id)
  );
}

export function getLatestReversibleTransaction(db) {
  return db.get(
    `SELECT t.*,
            p.name AS party_name,
            c.name AS commodity_name
     FROM transactions t
     LEFT JOIN parties p ON t.party_id = p.id
     LEFT JOIN commodities c ON t.commodity_id = c.id
     WHERE t.status = 'confirmed' AND t.type != 'reversal'
     ORDER BY t.id DESC
     LIMIT 1`
  );
}

/**
 * Computes party-wise overdue ageing (0-7d, 8-15d, 16-30d, 30+d) from unpaid credit sales.
 */
export function computePartyAgeing(db) {
  const parties = db.all('SELECT id, name, net_balance, credit_limit, whatsapp_number FROM parties WHERE is_active = 1 AND net_balance > 0');
  const nowMs = Date.now();
  const rows = [];

  for (const p of parties) {
    let remainingToAllocate = Number(p.net_balance);
    const buckets = { d0_7: 0, d8_15: 0, d16_30: 0, d30_plus: 0 };
    let oldestDays = 0;

    const unpaidSales = db.all(
      `SELECT remaining_amount, transaction_date
       FROM transactions
       WHERE party_id = ? AND type = 'sale' AND status = 'confirmed' AND remaining_amount > 0
       ORDER BY transaction_date DESC`,
      p.id
    );

    for (const s of unpaidSales) {
      if (remainingToAllocate <= 0) break;
      const take = Math.min(remainingToAllocate, Number(s.remaining_amount));
      const txMs = new Date(s.transaction_date.includes('T') ? s.transaction_date : s.transaction_date.replace(' ', 'T') + 'Z').getTime();
      const days = Math.max(0, Math.floor((nowMs - txMs) / (1000 * 60 * 60 * 24)));
      if (days > oldestDays) oldestDays = days;

      if (days <= 7) buckets.d0_7 = round2(buckets.d0_7 + take);
      else if (days <= 15) buckets.d8_15 = round2(buckets.d8_15 + take);
      else if (days <= 30) buckets.d16_30 = round2(buckets.d16_30 + take);
      else buckets.d30_plus = round2(buckets.d30_plus + take);

      remainingToAllocate = round2(remainingToAllocate - take);
    }

    if (remainingToAllocate > 0) {
      // Remaining opening balance assumed 30+ days
      buckets.d30_plus = round2(buckets.d30_plus + remainingToAllocate);
      if (oldestDays < 31) oldestDays = 31;
    }

    const overdueOver7 = round2(buckets.d8_15 + buckets.d16_30 + buckets.d30_plus);
    rows.push({
      partyId: p.id,
      partyName: p.name,
      whatsappNumber: p.whatsapp_number,
      netReceivable: Number(p.net_balance),
      creditLimit: Number(p.credit_limit || 0),
      overCreditLimit: Number(p.credit_limit || 0) > 0 && Number(p.net_balance) > Number(p.credit_limit),
      oldestDays,
      overdueOver7,
      ...buckets,
    });
  }

  return rows;
}

export function executeBusinessQuery(db, parsed) {
  const { intent } = parsed;

  if (intent === 'balance_query') {
    if (!parsed.partyId) {
      if (parsed.ambiguousParty) {
        return {
          answer: `Multiple parties match: ${parsed.partyCandidates.map((c) => c.name).join(', ')}. Kripya poora naam batayein.`,
          data: { candidates: parsed.partyCandidates },
        };
      }
      if (parsed.party) {
        return { answer: `Party "${parsed.party}" aapke khata mein nahi mili.`, data: null };
      }
      const topReceivables = db.all(
        'SELECT name, net_balance, crates_balance, boris_balance FROM parties WHERE is_active = 1 AND net_balance != 0 ORDER BY ABS(net_balance) DESC LIMIT 5'
      );
      if (topReceivables.length === 0) return { answer: 'Sabhi parties ka balance zero hai.', data: [] };
      const summary = topReceivables
        .map((p) => `${p.name}: ${formatINR(Math.abs(p.net_balance))} ${p.net_balance > 0 ? 'Lena' : 'Dena'}`)
        .join(', ');
      return { answer: `Mukhya party balances: ${summary}.`, data: topReceivables };
    }

    const party = db.get('SELECT * FROM parties WHERE id = ?', parsed.partyId);
    if (!party) return { answer: 'Party record nahi mila.', data: null };
    const bal = Number(party.net_balance);
    const containerNote =
      party.crates_balance !== 0 || party.boris_balance !== 0
        ? ` Crates balance: ${party.crates_balance}, Boris: ${party.boris_balance}.`
        : '';
    if (bal > 0) {
      return {
        answer: `${party.name} ka ${formatINR(bal)} baaki hai (aapko lena hai / receivable).${containerNote}`,
        data: { partyId: party.id, party: party.name, receivable: bal, payable: 0, netBalance: bal },
      };
    }
    if (bal < 0) {
      return {
        answer: `${party.name} ko ${formatINR(Math.abs(bal))} dena hai (payable).${containerNote}`,
        data: { partyId: party.id, party: party.name, receivable: 0, payable: Math.abs(bal), netBalance: bal },
      };
    }
    return {
      answer: `${party.name} ka hisaab clear hai (₹0 balance).${containerNote}`,
      data: { partyId: party.id, party: party.name, receivable: 0, payable: 0, netBalance: 0 },
    };
  }

  if (intent === 'inventory_query') {
    if (!parsed.commodityId) {
      const items = db.all('SELECT name, stock_qty, base_unit, min_stock_threshold FROM commodities WHERE is_active = 1 ORDER BY name');
      const summary = items.map((c) => `${c.name}: ${c.stock_qty} ${c.base_unit}`).join(', ');
      return { answer: `Current stock: ${summary}.`, data: items };
    }

    const c = db.get('SELECT * FROM commodities WHERE id = ?', parsed.commodityId);
    if (!c) return { answer: 'Commodity nahi mili.', data: null };
    const lowWarning = c.stock_qty <= c.min_stock_threshold ? ' (Low stock alert!)' : '';
    const boriNote = c.bori_weight_kg ? ` (~${(c.stock_qty / c.bori_weight_kg).toFixed(1)} bori @ ${c.bori_weight_kg} kg/bori)` : '';
    return {
      answer: `${c.name} ka ${c.stock_qty} ${c.base_unit}${boriNote} stock mein bacha hai.${lowWarning}`,
      data: c,
    };
  }

  if (intent === 'sales_query' || intent === 'purchase_query') {
    const isPurchase = intent === 'purchase_query';
    const label = isPurchase ? 'purchase' : 'sale';
    const scope = parsed.dateScope || 'today';

    let dateCondition = "date(transaction_date, 'localtime') = date('now', 'localtime')";
    let scopeLabel = 'Aaj ki';
    if (scope === 'yesterday') {
      dateCondition = "date(transaction_date, 'localtime') = date('now', 'localtime', '-1 day')";
      scopeLabel = 'Kal ki';
    } else if (scope === 'week') {
      dateCondition = "date(transaction_date, 'localtime') >= date('now', 'localtime', '-6 days')";
      scopeLabel = 'Is hafte ki';
    } else if (scope === 'month') {
      dateCondition = "strftime('%Y-%m', transaction_date, 'localtime') = strftime('%Y-%m', 'now', 'localtime')";
      scopeLabel = 'Is mahine ki';
    }

    const typeFilter = isPurchase ? "type IN ('purchase', 'farmer_patti')" : "type = 'sale'";
    const stats = db.get(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS total, COALESCE(SUM(paid_amount), 0) AS paid
       FROM transactions
       WHERE ${typeFilter} AND status = 'confirmed' AND ${dateCondition}`
    );

    if (!stats || stats.count === 0) {
      return { answer: `${scopeLabel} koi ${label} record nahi hui hai.`, data: { scope, count: 0, total: 0, paid: 0 } };
    }
    return {
      answer: `${scopeLabel} total ${label} ${formatINR(stats.total)} hai (${stats.count} transaction${stats.count > 1 ? 's' : ''}, paid ${formatINR(stats.paid)}).`,
      data: { scope, count: stats.count, total: stats.total, paid: stats.paid },
    };
  }

  if (intent === 'transaction_history') {
    if (parsed.party && !parsed.partyId) {
      return { answer: `Party "${parsed.party}" aapke khata mein nahi mili.`, data: null };
    }
    const row = parsed.partyId
      ? db.get(
          `SELECT t.*, p.name AS party_name, c.name AS commodity_name
           FROM transactions t
           LEFT JOIN parties p ON t.party_id = p.id
           LEFT JOIN commodities c ON t.commodity_id = c.id
           WHERE t.party_id = ? AND t.status = 'confirmed'
           ORDER BY t.id DESC LIMIT 1`,
          parsed.partyId
        )
      : db.get(
          `SELECT t.*, p.name AS party_name, c.name AS commodity_name
           FROM transactions t
           LEFT JOIN parties p ON t.party_id = p.id
           LEFT JOIN commodities c ON t.commodity_id = c.id
           WHERE t.status = 'confirmed'
           ORDER BY t.id DESC LIMIT 1`
        );

    if (!row) {
      return {
        answer: parsed.party ? `${parsed.party} ki koi transaction entry nahi mili.` : 'Abhi tak koi transaction nahi hai.',
        data: null,
      };
    }

    const detail =
      row.commodity_name && row.quantity > 0
        ? `${row.quantity} ${row.unit} ${row.commodity_name} (${formatINR(row.total_amount)})`
        : `${formatINR(row.total_amount)}`;
    return {
      answer: `${row.party_name || 'Stock'} ki last entry (${row.receipt_number}): ${row.type.replace('_', ' ')} — ${detail}, ${row.transaction_date}.`,
      data: row,
    };
  }

  return { answer: 'Kripya apna sawal dobara poochhein.', data: null };
}

export function buildPartyLedger(db, partyId) {
  const party = db.get('SELECT * FROM parties WHERE id = ?', Number(partyId));
  if (!party) throw new AppError(404, 'PARTY_NOT_FOUND', 'Party not found.');

  const txs = db.all(
    `SELECT t.*, c.name AS commodity_name
     FROM transactions t
     LEFT JOIN commodities c ON t.commodity_id = c.id
     WHERE t.party_id = ?
     ORDER BY t.transaction_date ASC, t.id ASC`,
    party.id
  );

  const entries = [];
  let running = Number(party.opening_balance || 0);

  entries.push({
    id: 'opening',
    date: party.created_at,
    receiptNumber: '-',
    particulars: 'Opening Balance',
    debit: running > 0 ? running : 0,
    credit: running < 0 ? Math.abs(running) : 0,
    runningBalance: running,
    status: 'confirmed',
  });

  for (const tx of txs) {
    if (tx.type === 'reversal') {
      const orig = txs.find((x) => x.id === tx.reversal_of_id);
      if (!orig) continue;
      let revDebit = 0;
      let revCredit = 0;
      if (orig.type === 'sale') revCredit = orig.remaining_amount;
      else if (orig.type === 'purchase' || orig.type === 'farmer_patti') revDebit = orig.remaining_amount;
      else if (orig.type === 'payment_received') revDebit = orig.total_amount;
      else if (orig.type === 'payment_made') revCredit = orig.total_amount;

      running = round2(running + revDebit - revCredit);
      entries.push({
        id: `tx-${tx.id}`,
        transactionId: tx.id,
        date: tx.transaction_date,
        receiptNumber: tx.receipt_number,
        particulars: `Reversal of ${orig.receipt_number}`,
        debit: revDebit,
        credit: revCredit,
        runningBalance: running,
        status: 'confirmed',
      });
      continue;
    }

    if (tx.type === 'sale') {
      running = round2(running + tx.total_amount);
      const chargesNote = tx.total_charges > 0 ? ` (+Charges ${formatINR(tx.total_charges)})` : '';
      entries.push({
        id: `tx-${tx.id}-bill`,
        transactionId: tx.id,
        date: tx.transaction_date,
        receiptNumber: tx.receipt_number,
        particulars: `Sale: ${tx.quantity} ${tx.unit} ${tx.commodity_name || ''} @ ${formatINR(tx.rate)}/${tx.rate_unit}${chargesNote}`,
        debit: tx.total_amount,
        credit: 0,
        runningBalance: running,
        status: tx.status,
      });
      if (tx.paid_amount > 0) {
        running = round2(running - tx.paid_amount);
        entries.push({
          id: `tx-${tx.id}-pay`,
          transactionId: tx.id,
          date: tx.transaction_date,
          receiptNumber: tx.receipt_number,
          particulars: `Payment received with ${tx.receipt_number}`,
          debit: 0,
          credit: tx.paid_amount,
          runningBalance: running,
          status: tx.status,
        });
      }
    } else if (tx.type === 'purchase' || tx.type === 'farmer_patti') {
      running = round2(running - tx.total_amount);
      const label = tx.type === 'farmer_patti' ? 'Kisan Patti' : 'Purchase';
      const chargesNote = tx.total_charges > 0 ? ` (Net after ${formatINR(tx.total_charges)} charges)` : '';
      entries.push({
        id: `tx-${tx.id}-bill`,
        transactionId: tx.id,
        date: tx.transaction_date,
        receiptNumber: tx.receipt_number,
        particulars: `${label}: ${tx.quantity} ${tx.unit} ${tx.commodity_name || ''} @ ${formatINR(tx.rate)}/${tx.rate_unit}${chargesNote}`,
        debit: 0,
        credit: tx.total_amount,
        runningBalance: running,
        status: tx.status,
      });
      if (tx.paid_amount > 0) {
        running = round2(running + tx.paid_amount);
        entries.push({
          id: `tx-${tx.id}-pay`,
          transactionId: tx.id,
          date: tx.transaction_date,
          receiptNumber: tx.receipt_number,
          particulars: `Payment made with ${tx.receipt_number}`,
          debit: tx.paid_amount,
          credit: 0,
          runningBalance: running,
          status: tx.status,
        });
      }
    } else if (tx.type === 'payment_received') {
      running = round2(running - tx.total_amount);
      entries.push({
        id: `tx-${tx.id}`,
        transactionId: tx.id,
        date: tx.transaction_date,
        receiptNumber: tx.receipt_number,
        particulars: `Payment Received${tx.notes ? ` (${tx.notes})` : ''}`,
        debit: 0,
        credit: tx.total_amount,
        runningBalance: running,
        status: tx.status,
      });
    } else if (tx.type === 'payment_made') {
      running = round2(running + tx.total_amount);
      entries.push({
        id: `tx-${tx.id}`,
        transactionId: tx.id,
        date: tx.transaction_date,
        receiptNumber: tx.receipt_number,
        particulars: `Payment Made${tx.notes ? ` (${tx.notes})` : ''}`,
        debit: tx.total_amount,
        credit: 0,
        runningBalance: running,
        status: tx.status,
      });
    }
  }

  const containerMovements = db.all(
    'SELECT * FROM container_movements WHERE party_id = ? ORDER BY id DESC LIMIT 30',
    party.id
  );

  return {
    party: {
      ...party,
      receivable: party.net_balance > 0 ? party.net_balance : 0,
      payable: party.net_balance < 0 ? Math.abs(party.net_balance) : 0,
    },
    entries,
    containerMovements,
  };
}
