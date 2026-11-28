import express from 'express';
import { commitTransaction, getTransactionById, reverseTransaction } from '../services/transactionService.js';
import { AppError, formatINR } from '../utils/errors.js';

export function createTransactionRouter(getDb) {
  const router = express.Router();

  router.get('/', (req, res, next) => {
    try {
      const db = getDb();
      const { type = 'all', partyId = '', status = 'all', search = '', limit = '100' } = req.query;

      const conditions = [];
      const params = [];

      if (type !== 'all') {
        conditions.push('t.type = ?');
        params.push(type);
      }
      if (partyId) {
        conditions.push('t.party_id = ?');
        params.push(Number(partyId));
      }
      if (status !== 'all') {
        conditions.push('t.status = ?');
        params.push(status);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      let rows = db.all(
        `SELECT t.*, p.name AS party_name, p.whatsapp_number AS party_whatsapp, p.net_balance AS party_net_balance,
                c.name AS commodity_name, c.hindi_name AS commodity_hindi_name
         FROM transactions t
         LEFT JOIN parties p ON t.party_id = p.id
         LEFT JOIN commodities c ON t.commodity_id = c.id
         ${where}
         ORDER BY t.id DESC
         LIMIT ?`,
        ...params,
        Math.min(250, Number.parseInt(limit, 10) || 100)
      );

      if (search) {
        const q = String(search).toLowerCase();
        rows = rows.filter(
          (r) =>
            (r.receipt_number && r.receipt_number.toLowerCase().includes(q)) ||
            (r.party_name && r.party_name.toLowerCase().includes(q)) ||
            (r.commodity_name && r.commodity_name.toLowerCase().includes(q)) ||
            (r.original_transcript && r.original_transcript.toLowerCase().includes(q))
        );
      }

      res.json({ transactions: rows });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      const db = getDb();
      const result = commitTransaction(db, {
        ...req.body,
        source: req.body?.source || 'manual',
      });
      res.status(result.duplicate ? 200 : 201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', (req, res, next) => {
    try {
      const db = getDb();
      const tx = getTransactionById(db, Number(req.params.id));
      if (!tx) throw new AppError(404, 'TX_NOT_FOUND', 'Transaction not found.');
      res.json({ transaction: tx });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/receipt', (req, res, next) => {
    try {
      const db = getDb();
      const tx = getTransactionById(db, Number(req.params.id));
      if (!tx) throw new AppError(404, 'TX_NOT_FOUND', 'Transaction not found.');
      const business = db.get('SELECT * FROM businesses WHERE id = 1');

      const docTitle = tx.type === 'farmer_patti' ? 'KISAN PATTI (6R)' : tx.type === 'sale' ? 'BUYER BIJAK / BILL' : 'MANDI RECEIPT';
      const chargeLines = [];
      if (tx.total_charges > 0) {
        chargeLines.push(`Goods Subtotal: ${formatINR(tx.subtotal_amount || tx.total_amount)}`);
        if (tx.arhat_amount > 0) chargeLines.push(`Arhat (${tx.arhat_pct}%): ${formatINR(tx.arhat_amount)}`);
        if (tx.hamali_amount > 0) chargeLines.push(`Hamali: ${formatINR(tx.hamali_amount)}`);
        if (tx.tulai_amount > 0) chargeLines.push(`Tulai: ${formatINR(tx.tulai_amount)}`);
        if (tx.bardan_amount > 0) chargeLines.push(`Bardan: ${formatINR(tx.bardan_amount)}`);
        if (tx.apmc_cess_amount > 0) chargeLines.push(`APMC Cess (${tx.apmc_cess_pct}%): ${formatINR(tx.apmc_cess_amount)}`);
      }
      if (tx.peshgi_deducted > 0) {
        chargeLines.push(`Peshgi/Advance Deducted: ${formatINR(tx.peshgi_deducted)}`);
      }

      const lines = [
        `*${business?.name || 'Mandi Khata'}* (${docTitle})`,
        business?.mandi_name ? `${business.mandi_name}` : null,
        `Receipt No: *${tx.receipt_number}*`,
        `Date: ${tx.transaction_date}`,
        tx.lot_number ? `Lot: ${tx.lot_number}${tx.vehicle_number ? ` | Vehicle: ${tx.vehicle_number}` : ''}` : null,
        tx.party_name ? `Party: ${tx.party_name}` : null,
        tx.commodity_name ? `Item: ${tx.commodity_name}` : null,
        tx.quantity > 0 ? `Quantity: ${tx.quantity} ${tx.unit}` : null,
        tx.rate > 0 ? `Rate: ${formatINR(tx.rate)}/${tx.rate_unit}` : null,
        ...chargeLines,
        `Net Bill Amount: *${formatINR(tx.total_amount)}*`,
        `Paid Amount: ${formatINR(tx.paid_amount)}`,
        `This Bill Balance: ${formatINR(tx.remaining_amount)}`,
        tx.party_name && tx.party_net_balance !== null
          ? `Total Party Balance: *${formatINR(Math.abs(tx.party_net_balance))}* (${tx.party_net_balance >= 0 ? 'Receivable' : 'Payable'})`
          : null,
        business?.upi_id && tx.remaining_amount > 0 ? `Pay via UPI: ${business.upi_id}` : null,
        '',
        'Thank you for your business! — Generated via Mandi Khata',
      ].filter((line) => line !== null);

      const whatsappText = lines.join('\n');
      const digits = (tx.party_whatsapp || '').replace(/\D/g, '');
      const waBase = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
      const whatsappUrl = `${waBase}?text=${encodeURIComponent(whatsappText)}`;

      const payAmount = tx.remaining_amount > 0 ? tx.remaining_amount : tx.total_amount;
      const upiUrl =
        business?.upi_id && payAmount > 0
          ? `upi://pay?pa=${encodeURIComponent(business.upi_id)}&pn=${encodeURIComponent(business.upi_name || business.name)}&am=${payAmount}&cu=INR&tn=${encodeURIComponent(tx.receipt_number)}`
          : '';

      res.json({
        receipt: {
          docTitle,
          business,
          transaction: tx,
          whatsappText,
          whatsappUrl,
          upiUrl,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/reverse', (req, res, next) => {
    try {
      const db = getDb();
      const { reason = 'Reversed by trader', source = 'manual' } = req.body || {};
      const result = reverseTransaction(db, Number(req.params.id), { reason, source });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
