import express from 'express';
import { assertOwnerRole, commitTransaction, recordWastage } from '../services/transactionService.js';
import { AppError } from '../utils/errors.js';

export function createInventoryRouter(getDb) {
  const router = express.Router();

  router.get('/', (req, res, next) => {
    try {
      const db = getDb();
      const { search = '', status = 'all' } = req.query;
      let items = db.all(
        `SELECT *, ROUND(stock_qty * avg_rate, 2) AS stock_value,
                CASE WHEN stock_qty <= min_stock_threshold THEN 1 ELSE 0 END AS is_low_stock
         FROM commodities WHERE is_active = 1 ORDER BY name ASC`
      );

      if (search) {
        const q = String(search).toLowerCase();
        items = items.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.hindi_name && c.hindi_name.includes(q)) ||
            (c.aliases && c.aliases.toLowerCase().includes(q))
        );
      }

      if (status === 'low') {
        items = items.filter((c) => c.stock_qty <= c.min_stock_threshold);
      } else if (status === 'ok') {
        items = items.filter((c) => c.stock_qty > c.min_stock_threshold);
      }

      res.json({ commodities: items });
    } catch (err) {
      next(err);
    }
  });

  router.get('/lots', (req, res, next) => {
    try {
      const db = getDb();
      const { commodityId = '' } = req.query;
      const where = commodityId ? 'WHERE l.commodity_id = ?' : '';
      const params = commodityId ? [Number(commodityId)] : [];
      const lots = db.all(
        `SELECT l.*, c.name AS commodity_name, c.base_unit, p.name AS supplier_name
         FROM lots l
         JOIN commodities c ON l.commodity_id = c.id
         LEFT JOIN parties p ON l.supplier_party_id = p.id
         ${where}
         ORDER BY l.id DESC LIMIT 100`,
        ...params
      );
      res.json({ lots });
    } catch (err) {
      next(err);
    }
  });

  router.post('/lots', (req, res, next) => {
    try {
      const db = getDb();
      const {
        lot_number = '',
        commodity_id,
        supplier_party_id = null,
        vehicle_number = '',
        driver_name = '',
        quantity,
        unit = 'kg',
        rate = 0,
        notes = '',
      } = req.body || {};

      const type = supplier_party_id ? 'purchase' : 'stock_received';
      const result = commitTransaction(db, {
        type,
        partyId: supplier_party_id ? Number(supplier_party_id) : null,
        commodityId: Number(commodity_id),
        quantity: Number(quantity),
        unit,
        rate: Number(rate || 0),
        lotNumber: lot_number,
        vehicleNumber: vehicle_number,
        driverName: driver_name,
        notes,
        source: 'manual',
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      const db = getDb();
      const {
        name,
        hindi_name = '',
        aliases = [],
        base_unit = 'kg',
        default_unit = 'kg',
        bori_weight_kg = null,
        stock_qty = 0,
        avg_rate = 0,
        min_stock_threshold = 50,
      } = req.body || {};

      if (!name || !String(name).trim()) {
        throw new AppError(400, 'INVALID_NAME', 'Commodity name is required.');
      }
      if (!['kg', 'piece'].includes(base_unit)) {
        throw new AppError(400, 'INVALID_UNIT', 'Base unit must be kg or piece.');
      }
      const stockNum = Number(stock_qty);
      const rateNum = Number(avg_rate);
      const minNum = Number(min_stock_threshold);
      const boriNum = bori_weight_kg === '' || bori_weight_kg === null || bori_weight_kg === undefined ? null : Number(bori_weight_kg);

      if (stockNum < 0 || rateNum < 0 || minNum < 0 || (boriNum !== null && boriNum <= 0)) {
        throw new AppError(400, 'INVALID_NUMBERS', 'Stock, rate, threshold, and bori weight must be valid positive numbers.');
      }

      const aliasList = Array.isArray(aliases)
        ? aliases
        : String(aliases)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      const created = db.transaction(() => {
        const resInsert = db.run(
          `INSERT INTO commodities (business_id, name, hindi_name, aliases, base_unit, default_unit, bori_weight_kg, stock_qty, avg_rate, min_stock_threshold)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          String(name).trim(),
          String(hindi_name).trim(),
          JSON.stringify(aliasList),
          base_unit,
          default_unit,
          boriNum,
          stockNum,
          rateNum,
          minNum
        );
        const id = Number(resInsert.lastInsertRowid);
        if (stockNum > 0) {
          db.run(
            `INSERT INTO inventory_movements (business_id, commodity_id, movement_type, qty_change, unit, stock_before, stock_after, notes)
             VALUES (1, ?, 'adjustment', ?, ?, 0, ?, 'Opening stock added')`,
            id,
            stockNum,
            base_unit,
            stockNum
          );
        }
        return db.get('SELECT *, ROUND(stock_qty * avg_rate, 2) AS stock_value FROM commodities WHERE id = ?', id);
      });

      res.status(201).json({ commodity: created });
    } catch (err) {
      if (String(err?.message).includes('UNIQUE constraint')) {
        return next(new AppError(409, 'DUPLICATE_COMMODITY', 'A commodity with this name already exists.'));
      }
      next(err);
    }
  });

  router.put('/:id', (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const existing = db.get('SELECT * FROM commodities WHERE id = ? AND is_active = 1', id);
      if (!existing) throw new AppError(404, 'COMMODITY_NOT_FOUND', 'Commodity not found.');

      const {
        name = existing.name,
        hindi_name = existing.hindi_name,
        aliases,
        base_unit = existing.base_unit,
        default_unit = existing.default_unit,
        bori_weight_kg = existing.bori_weight_kg,
        avg_rate = existing.avg_rate,
        min_stock_threshold = existing.min_stock_threshold,
      } = req.body || {};

      const boriNum = bori_weight_kg === '' || bori_weight_kg === null || bori_weight_kg === undefined ? null : Number(bori_weight_kg);
      if (boriNum !== null && (!Number.isFinite(boriNum) || boriNum <= 0)) {
        throw new AppError(400, 'INVALID_BORI_WEIGHT', 'Bori weight must be greater than 0 kg.');
      }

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
        `UPDATE commodities
         SET name = ?, hindi_name = ?, aliases = ?, base_unit = ?, default_unit = ?, bori_weight_kg = ?, avg_rate = ?, min_stock_threshold = ?, updated_at = datetime('now')
         WHERE id = ?`,
        String(name).trim(),
        String(hindi_name).trim(),
        aliasJson,
        base_unit,
        default_unit,
        boriNum,
        Number(avg_rate),
        Number(min_stock_threshold),
        id
      );

      const updated = db.get('SELECT *, ROUND(stock_qty * avg_rate, 2) AS stock_value FROM commodities WHERE id = ?', id);
      res.json({ commodity: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/adjust-stock', (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const { qtyChange, newStockQty, notes = 'Manual stock adjustment' } = req.body || {};

      const updated = db.transaction(() => {
        const c = db.get('SELECT * FROM commodities WHERE id = ? AND is_active = 1', id);
        if (!c) throw new AppError(404, 'COMMODITY_NOT_FOUND', 'Commodity not found.');

        const before = Number(c.stock_qty);
        let after = before;
        let delta = 0;

        if (newStockQty !== undefined && newStockQty !== null && newStockQty !== '') {
          after = Number(newStockQty);
          delta = Math.round((after - before) * 1000) / 1000;
        } else {
          delta = Number(qtyChange);
          after = Math.round((before + delta) * 1000) / 1000;
        }

        if (!Number.isFinite(after) || after < 0) {
          throw new AppError(400, 'INVALID_STOCK', 'Resulting stock cannot be negative.');
        }

        db.run("UPDATE commodities SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?", after, id);
        db.run(
          `INSERT INTO inventory_movements (business_id, commodity_id, movement_type, qty_change, unit, stock_before, stock_after, notes)
           VALUES (1, ?, 'adjustment', ?, ?, ?, ?, ?)`,
          id,
          delta,
          c.base_unit,
          before,
          after,
          String(notes)
        );
        db.run(
          `INSERT INTO audit_logs (business_id, entity_type, entity_id, action, actor, source, summary, details)
           VALUES (1, 'commodity', ?, 'stock_adjusted', 'trader', 'manual', ?, ?)`,
          id,
          `Adjusted ${c.name} stock: ${before} -> ${after} ${c.base_unit}`,
          JSON.stringify({ before, after, delta, notes })
        );

        return db.get('SELECT *, ROUND(stock_qty * avg_rate, 2) AS stock_value FROM commodities WHERE id = ?', id);
      });

      res.json({ commodity: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/wastage', (req, res, next) => {
    try {
      const db = getDb();
      const commodity = recordWastage(db, Number(req.params.id), req.body || {});
      res.json({ commodity });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', (req, res, next) => {
    try {
      const db = getDb();
      assertOwnerRole(db, 'delete a commodity');
      const id = Number(req.params.id);
      const c = db.get('SELECT * FROM commodities WHERE id = ? AND is_active = 1', id);
      if (!c) throw new AppError(404, 'COMMODITY_NOT_FOUND', 'Commodity not found.');

      const txRef = db.get('SELECT COUNT(*) AS cnt FROM transactions WHERE commodity_id = ?', id);
      if (txRef.cnt > 0) {
        throw new AppError(409, 'COMMODITY_IN_USE', `Cannot delete ${c.name} because it is referenced in ${txRef.cnt} transaction(s).`);
      }

      db.run('UPDATE commodities SET is_active = 0, updated_at = datetime("now") WHERE id = ?', id);
      res.json({ deleted: true, id });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/movements', (req, res, next) => {
    try {
      const db = getDb();
      const id = Number(req.params.id);
      const movements = db.all(
        `SELECT m.*, t.receipt_number
         FROM inventory_movements m
         LEFT JOIN transactions t ON m.transaction_id = t.id
         WHERE m.commodity_id = ?
         ORDER BY m.id DESC
         LIMIT 50`,
        id
      );
      res.json({ movements });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
