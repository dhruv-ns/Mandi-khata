import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../server/src/database/db.js';
import { parseMandiCommand } from '../server/src/parser/commandParser.js';
import {
  buildPartyLedger,
  commitTransaction,
  computePartyAgeing,
  executeBusinessQuery,
  getLatestReversibleTransaction,
  recordContainerMovement,
  recordWastage,
  reverseTransaction,
} from '../server/src/services/transactionService.js';

describe('Transaction Engine, Inventory Sync & Party Khata', () => {
  let db;
  let ramesh;
  let suresh;
  let aloo;
  let tamatar;
  let chawal;

  beforeEach(() => {
    db = createDatabase(':memory:', { seed: true });
    ramesh = db.get("SELECT * FROM parties WHERE name = 'Ramesh Kumar'");
    suresh = db.get("SELECT * FROM parties WHERE name = 'Suresh Traders'");
    aloo = db.get("SELECT * FROM commodities WHERE name = 'Aloo'");
    tamatar = db.get("SELECT * FROM commodities WHERE name = 'Tamatar'");
    chawal = db.get("SELECT * FROM commodities WHERE name = 'Chawal'");
  });

  it('commits a credit sale and atomically updates inventory, party balance, and audit log', () => {
    const stockBefore = aloo.stock_qty;
    const balBefore = ramesh.net_balance;

    const { transaction } = commitTransaction(db, {
      type: 'sale',
      partyId: ramesh.id,
      commodityId: aloo.id,
      quantity: 60,
      unit: 'kg',
      rate: 25,
      source: 'voice',
      originalTranscript: 'Ramesh ko 60 kilo aloo diye, rate 25 rupaye kilo.',
    });

    assert.equal(transaction.total_amount, 1500);
    assert.equal(transaction.remaining_amount, 1500);
    assert.equal(transaction.payment_mode, 'credit');

    const updatedAloo = db.get('SELECT * FROM commodities WHERE id = ?', aloo.id);
    const updatedRamesh = db.get('SELECT * FROM parties WHERE id = ?', ramesh.id);
    assert.equal(updatedAloo.stock_qty, stockBefore - 60);
    assert.equal(updatedRamesh.net_balance, balBefore + 1500);

    const movement = db.get('SELECT * FROM inventory_movements WHERE transaction_id = ?', transaction.id);
    assert.equal(movement.qty_change, -60);
    assert.equal(movement.stock_after, stockBefore - 60);

    const audit = db.get('SELECT * FROM audit_logs WHERE entity_id = ? AND action = ?', transaction.id, 'confirmed');
    assert.ok(audit);
  });

  it('commits a purchase with bori conversion and partial payment', () => {
    const stockBefore = chawal.stock_qty;
    const balBefore = suresh.net_balance;

    const { transaction } = commitTransaction(db, {
      type: 'purchase',
      partyId: suresh.id,
      commodityId: chawal.id,
      quantity: 4,
      unit: 'bori', // 4 * 25 kg = 100 kg
      rate: 50,
      rateUnit: 'kg',
      paidAmount: 2000,
      source: 'text',
      originalTranscript: 'Suresh se 4 bori chawal kharida 50 rupaye kilo, 2000 cash diya',
    });

    assert.equal(transaction.normalized_qty, 100);
    assert.equal(transaction.total_amount, 5000);
    assert.equal(transaction.paid_amount, 2000);
    assert.equal(transaction.remaining_amount, 3000);
    assert.equal(transaction.payment_mode, 'partial');

    const updatedChawal = db.get('SELECT * FROM commodities WHERE id = ?', chawal.id);
    const updatedSuresh = db.get('SELECT * FROM parties WHERE id = ?', suresh.id);
    assert.equal(updatedChawal.stock_qty, stockBefore + 100);
    assert.equal(updatedSuresh.net_balance, balBefore - 3000);
  });

  it('prevents overselling when negative stock is disabled', () => {
    assert.throws(
      () =>
        commitTransaction(db, {
          type: 'sale',
          partyId: ramesh.id,
          commodityId: tamatar.id,
          quantity: 9999,
          unit: 'kg',
          rate: 40,
        }),
      (err) => err.code === 'INSUFFICIENT_STOCK'
    );

    const afterTamatar = db.get('SELECT * FROM commodities WHERE id = ?', tamatar.id);
    assert.equal(afterTamatar.stock_qty, tamatar.stock_qty);
  });

  it('refuses bori transaction when commodity has no configured bori weight', () => {
    assert.throws(
      () =>
        commitTransaction(db, {
          type: 'sale',
          partyId: ramesh.id,
          commodityId: tamatar.id,
          quantity: 2,
          unit: 'bori',
          rate: 800,
        }),
      (err) => err.code === 'MISSING_BORI_WEIGHT'
    );
  });

  it('prevents duplicate submissions via idempotencyKey', () => {
    const first = commitTransaction(db, {
      type: 'payment_received',
      partyId: ramesh.id,
      amount: 500,
      idempotencyKey: 'unique-pay-1',
    });
    const second = commitTransaction(db, {
      type: 'payment_received',
      partyId: ramesh.id,
      amount: 500,
      idempotencyKey: 'unique-pay-1',
    });

    assert.equal(first.duplicate, false);
    assert.equal(second.duplicate, true);
    assert.equal(first.transaction.id, second.transaction.id);

    const updatedRamesh = db.get('SELECT * FROM parties WHERE id = ?', ramesh.id);
    assert.equal(updatedRamesh.net_balance, ramesh.net_balance - 500);
  });

  it('reverses a confirmed transaction cleanly and restores stock & party balance without deleting history', () => {
    const stockStart = aloo.stock_qty;
    const balStart = ramesh.net_balance;

    const { transaction } = commitTransaction(db, {
      type: 'sale',
      partyId: ramesh.id,
      commodityId: aloo.id,
      quantity: 50,
      unit: 'kg',
      rate: 25,
    });

    assert.equal(db.get('SELECT stock_qty FROM commodities WHERE id = ?', aloo.id).stock_qty, stockStart - 50);
    assert.equal(db.get('SELECT net_balance FROM parties WHERE id = ?', ramesh.id).net_balance, balStart + 1250);

    const revResult = reverseTransaction(db, transaction.id, { reason: 'Undo test' });
    assert.equal(revResult.reversedTransaction.status, 'reversed');
    assert.equal(revResult.reversalRecord.type, 'reversal');
    assert.equal(db.get('SELECT stock_qty FROM commodities WHERE id = ?', aloo.id).stock_qty, stockStart);
    assert.equal(db.get('SELECT net_balance FROM parties WHERE id = ?', ramesh.id).net_balance, balStart);

    // Double reversal is blocked
    assert.throws(
      () => reverseTransaction(db, transaction.id),
      (err) => err.code === 'ALREADY_REVERSED'
    );
  });

  it('keeps party ledger running balance consistent with net_balance across sales, payments, and reversals', () => {
    const { transaction: s1 } = commitTransaction(db, {
      type: 'sale',
      partyId: ramesh.id,
      commodityId: aloo.id,
      quantity: 40,
      unit: 'kg',
      rate: 30,
      paidAmount: 200,
    });
    commitTransaction(db, {
      type: 'payment_received',
      partyId: ramesh.id,
      amount: 500,
    });
    reverseTransaction(db, s1.id);

    const ledger = buildPartyLedger(db, ramesh.id);
    const lastEntry = ledger.entries[ledger.entries.length - 1];
    assert.equal(lastEntry.runningBalance, ledger.party.net_balance);
  });

  it('executes business queries strictly from real database records', () => {
    const parties = db.all('SELECT * FROM parties WHERE is_active = 1');
    const commodities = db.all('SELECT * FROM commodities WHERE is_active = 1');

    const balParsed = parseMandiCommand('Ramesh ka balance kitna hai?', { parties, commodities });
    const balResult = executeBusinessQuery(db, balParsed);
    assert.ok(balResult.answer.includes('Ramesh Kumar'));
    assert.equal(balResult.data.netBalance, ramesh.net_balance);

    const invParsed = parseMandiCommand('Kitna aloo bacha hai?', { parties, commodities });
    const invResult = executeBusinessQuery(db, invParsed);
    assert.ok(invResult.answer.includes(String(aloo.stock_qty)));

    const missingParsed = parseMandiCommand('Kishan ka balance kitna hai?', { parties, commodities });
    const missingResult = executeBusinessQuery(db, missingParsed);
    assert.ok(missingResult.answer.includes('nahi mili'));

    const latest = getLatestReversibleTransaction(db);
    assert.ok(latest);
  });

  it('calculates Arhat, Hamali, Tulai, and APMC Cess on Buyer Bijak & Kisan Patti', () => {
    const hariram = db.get("SELECT * FROM parties WHERE name = 'Hariram Kisan'");
    // Buyer Bijak sale with Arhat 2%, Hamali 30, Tulai 20, APMC 1% on ₹2,000 subtotal
    const { transaction: bijak } = commitTransaction(db, {
      type: 'sale',
      partyId: ramesh.id,
      commodityId: aloo.id,
      quantity: 100,
      unit: 'kg',
      rate: 20,
      applyMandiCharges: true,
      arhatPct: 2,
      hamaliAmount: 30,
      tulaiAmount: 20,
      bardanAmount: 0,
      apmcCessPct: 1,
    });
    // Charges = 40 (2% arhat) + 30 + 20 + 20 (1% APMC) = 110 -> Total = 2110
    assert.equal(bijak.subtotal_amount, 2000);
    assert.equal(bijak.total_charges, 110);
    assert.equal(bijak.total_amount, 2110);

    // Kisan Patti: Gross ₹4,000, charges 170 (80 arhat + 30 hamali + 20 tulai + 40 APMC), peshgi 500 -> Net payable 3,330
    const { transaction: patti } = commitTransaction(db, {
      type: 'farmer_patti',
      partyId: hariram.id,
      commodityId: tamatar.id,
      quantity: 100,
      unit: 'kg',
      rate: 40,
      applyMandiCharges: true,
      arhatPct: 2,
      hamaliAmount: 30,
      tulaiAmount: 20,
      bardanAmount: 0,
      apmcCessPct: 1,
      peshgiDeducted: 500,
    });
    assert.equal(patti.subtotal_amount, 4000);
    assert.equal(patti.total_charges, 170);
    assert.equal(patti.peshgi_deducted, 500);
    assert.equal(patti.total_amount, 3330);
  });

  it('tracks Crate & Bori container ledger, Lot arrivals, Wastage, Ageing, and Munim role locks', () => {
    const cratesBefore = ramesh.crates_balance;
    const issued = recordContainerMovement(db, { partyId: ramesh.id, containerType: 'crate', direction: 'issued', qty: 10 });
    assert.equal(issued.party.crates_balance, cratesBefore + 10);
    const returned = recordContainerMovement(db, { partyId: ramesh.id, containerType: 'crate', direction: 'returned', qty: 4 });
    assert.equal(returned.party.crates_balance, cratesBefore + 6);

    const stockBefore = tamatar.stock_qty;
    recordWastage(db, tamatar.id, { qty: 10, movementType: 'wastage', lotNumber: 'LOT-TOM-309' });
    assert.equal(db.get('SELECT stock_qty FROM commodities WHERE id = ?', tamatar.id).stock_qty, stockBefore - 10);
    assert.equal(db.get("SELECT wastage_qty FROM lots WHERE lot_number = 'LOT-TOM-309'").wastage_qty, 20);

    const ageing = computePartyAgeing(db);
    assert.ok(ageing.some((a) => a.partyId === ramesh.id && a.overdueOver7 > 0));

    // Switch to Munim role -> reversal must be blocked
    db.run("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('active_operator_role', 'munim')");
    const { transaction: saleTx } = commitTransaction(db, {
      type: 'sale',
      partyId: ramesh.id,
      commodityId: aloo.id,
      quantity: 10,
      unit: 'kg',
      rate: 25,
    });
    assert.throws(
      () => reverseTransaction(db, saleTx.id),
      (err) => err.code === 'OWNER_ROLE_REQUIRED'
    );
  });

  it('reverses linked lot remaining_qty and crates_balance when a sale with lot and crates is reversed', () => {
    const cratesStart = ramesh.crates_balance;
    const lotStart = db.get("SELECT remaining_qty FROM lots WHERE lot_number = 'LOT-ALOO-101'").remaining_qty;

    const { transaction: saleWithLotAndCrates } = commitTransaction(db, {
      type: 'sale',
      partyId: ramesh.id,
      commodityId: aloo.id,
      quantity: 20,
      unit: 'kg',
      rate: 25,
      lotNumber: 'LOT-ALOO-101',
      cratesIssued: 5,
    });

    assert.equal(db.get("SELECT remaining_qty FROM lots WHERE lot_number = 'LOT-ALOO-101'").remaining_qty, lotStart - 20);
    assert.equal(db.get('SELECT crates_balance FROM parties WHERE id = ?', ramesh.id).crates_balance, cratesStart + 5);

    reverseTransaction(db, saleWithLotAndCrates.id, { reason: 'Revert lot + crates' });
    assert.equal(db.get("SELECT remaining_qty FROM lots WHERE lot_number = 'LOT-ALOO-101'").remaining_qty, lotStart);
    assert.equal(db.get('SELECT crates_balance FROM parties WHERE id = ?', ramesh.id).crates_balance, cratesStart);
  });
});

