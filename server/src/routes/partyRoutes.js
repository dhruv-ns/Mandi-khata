import express from 'express';
import { buildPartyLedger, computePartyAgeing, recordContainerMovement } from '../services/transactionService.js';
import { AppError, formatINR } from '../utils/errors.js';

export function createPartyRouter(getDb) {
  const router = express.Router();

  router.get('/', (req, res, next) => {
    try {
      const db = getDb();
      const { search = '', role = 'all' } = req.query;

      let parties = db.all(
        `SELECT *,
                CASE WHEN net_balance > 0 THEN net_balance ELSE 0 END AS receivable,
                CASE WHEN net_balance < 0 THEN ABS(net_balance) ELSE 0 END AS payable
         FROM parties
         WHERE is_active = 1
         ORDER BY name ASC`
      );

      const ageingList = computePartyAgeing(db);
      const ageingById = new Map(ageingList.map((a) => [a.partyId, a]));

      parties = parties.map((p) => {
        const age = ageingById.get(p.id);
        return {
          ...p,
          overdueOver7: age?.overdueOver7 || 0,
          oldestDays: age?.oldestDays || 0,
          overCreditLimit: Boolean(p.credit_limit > 0 && p.net_balance > p.credit_limit),
        };
      });

      if (role !== 'all') {
        parties = parties.filter((p) => p.role === role || p.role === 'both');
      }

      if (search) {
        const q = String(search).toLowerCase();
        parties = parties.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.phone && p.phone.includes(q)) ||
            (p.aliases && p.aliases.toLowerCase().includes(q))
        );
      }

      res.json({ parties });
    } catch (err) {
      next(err);
    }
  });

  router.get('/ageing', (_req, res, next) => {
    try {
      const db = getDb();
      res.json({ ageing: computePartyAgeing(db) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      const db = getDb();
      const {
        name,
        aliases = [],
        role = 'customer',
        phone = '',
        whatsapp_number = '',
        address = '',
        opening_balance = 0,
        opening_type = 'receivable',
        credit_limit = 0,
        notes = '',
      } = req.body || {};

      if (!name || !String(name).trim()) {
        throw new AppError(400, 'INVALID_NAME', 'Party name is required.');
      }
      if (!['customer', 'supplier', 'both', 'farmer'].includes(role)) {
        throw new AppError(400, 'INVALID_ROLE', 'Role must be customer, supplier, farmer, or both.');
      }

      const rawBal = Math.abs(Number(opening_balance || 0));
      const signedOpening = opening_type === 'payable' ? -rawBal : rawBal;
      const limitNum = Math.max(0, Number(credit_limit || 0));
      const aliasList = Array.isArray(aliases)
        ? aliases
        : String(aliases)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      const resInsert = db.run(
        `INSERT INTO parties (business_id, name, aliases, role, phone, whatsapp_number, address, opening_balance, net_balance, credit_limit, notes)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        String(name).trim(),
        JSON.stringify(aliasList),
        role,
        String(phone).trim(),
        String(whatsapp_number || phone).trim(),
        String(address).trim(),
        signedOpening,
        signedOpening,
        limitNum,
        String(notes).trim()
      );

      const party = db.get(
        `SELECT *,
                CASE WHEN net_balance > 0 THEN net_balance ELSE 0 END AS receivable,
                CASE WHEN net_balance < 0 THEN ABS(net_balance) ELSE 0 END AS payable
         FROM parties WHERE id = ?`,
        Number(resInsert.lastInsertRowid)
      );

      res.status(201).json({ party });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id', (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const existing = db.get('SELECT * FROM parties WHERE id = ? AND is_active = 1', id);
      if (!existing) throw new AppError(404, 'PARTY_NOT_FOUND', 'Party not found.');

      const {
        name = existing.name,
        aliases,
        role = existing.role,
        phone = existing.phone,
        whatsapp_number = existing.whatsapp_number,
        address = existing.address,
        credit_limit = existing.credit_limit,
        notes = existing.notes,
      } = req.body || {};

      const aliasJson =
        aliases === undefined
          ? existing.aliases
          : JSON.stringify(
              Array.isArray(aliases)
                ? aliases
                : String(aliases)
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
            );

      db.run(
        `UPDATE parties
         SET name = ?, aliases = ?, role = ?, phone = ?, whatsapp_number = ?, address = ?, credit_limit = ?, notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
        String(name).trim(),
        aliasJson,
        role,
        String(phone).trim(),
        String(whatsapp_number).trim(),
        String(address).trim(),
        Math.max(0, Number(credit_limit || 0)),
        String(notes).trim(),
        id
      );

      const updated = db.get(
        `SELECT *,
                CASE WHEN net_balance > 0 THEN net_balance ELSE 0 END AS receivable,
                CASE WHEN net_balance < 0 THEN ABS(net_balance) ELSE 0 END AS payable
         FROM parties WHERE id = ?`,
        id
      );
      res.json({ party: updated });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/ledger', (req, res, next) => {
    try {
      const db = getDb();
      const ledger = buildPartyLedger(db, Number(req.params.id));
      res.json(ledger);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/containers', (req, res, next) => {
    try {
      const db = getDb();
      const party = db.get('SELECT id, name, crates_balance, boris_balance FROM parties WHERE id = ? AND is_active = 1', Number(req.params.id));
      if (!party) throw new AppError(404, 'PARTY_NOT_FOUND', 'Party not found.');
      const movements = db.all('SELECT * FROM container_movements WHERE party_id = ? ORDER BY id DESC LIMIT 50', party.id);
      res.json({ party, movements });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/containers', (req, res, next) => {
    try {
      const db = getDb();
      const result = recordContainerMovement(db, {
        partyId: Number(req.params.id),
        containerType: req.body?.container_type || req.body?.containerType || 'crate',
        direction: req.body?.direction || 'issued',
        qty: Number(req.body?.qty),
        notes: req.body?.notes || '',
        source: 'manual',
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/reminder', (req, res, next) => {
    try {
      const db = getDb();
      const party = db.get('SELECT * FROM parties WHERE id = ? AND is_active = 1', Number(req.params.id));
      if (!party) throw new AppError(404, 'PARTY_NOT_FOUND', 'Party not found.');
      const business = db.get('SELECT * FROM businesses WHERE id = 1');
      const ageing = computePartyAgeing(db).find((a) => a.partyId === party.id);

      const amount = Math.max(0, Number(party.net_balance));
      const upiUrl = business?.upi_id
        ? `upi://pay?pa=${encodeURIComponent(business.upi_id)}&pn=${encodeURIComponent(business.upi_name || business.name)}&am=${amount}&cu=INR&tn=${encodeURIComponent(`Mandi Khata Payment - ${party.name}`)}`
        : '';

      const lines = [
        `Namaste *${party.name}* ji,`,
        `Aapka *${business?.name || 'Mandi Khata'}* mein baaki hisaab: *${formatINR(amount)}*`,
        ageing?.oldestDays > 7 ? `(Pending since ~${ageing.oldestDays} days)` : null,
        party.crates_balance > 0 ? `Khali Crates baaki: *${party.crates_balance}*` : null,
        party.boris_balance > 0 ? `Khali Boris baaki: *${party.boris_balance}*` : null,
        business?.upi_id ? `UPI ID for payment: *${business.upi_id}*` : null,
        'Kripya suvidha anusar payment kar dein. Dhanyavaad!',
      ].filter(Boolean);

      const text = lines.join('\n');
      const digits = (party.whatsapp_number || party.phone || '').replace(/\D/g, '');
      const whatsappUrl = `${digits ? `https://wa.me/${digits}` : 'https://wa.me/'}?text=${encodeURIComponent(text)}`;

      res.json({ reminder: { party, amount, text, whatsappUrl, upiUrl, upiId: business?.upi_id || '' } });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
