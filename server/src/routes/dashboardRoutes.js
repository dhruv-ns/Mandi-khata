import express from 'express';
import { SUPPORTED_LANGUAGES } from '../parser/regionalMappings.js';
import { assertOwnerRole, computePartyAgeing, getActiveOperatorRole } from '../services/transactionService.js';
import { AppError } from '../utils/errors.js';

export function createDashboardRouter(getDb) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    try {
      const db = getDb();
      db.get('SELECT 1 AS ok');
      res.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'error', database: 'disconnected' });
    }
  });

  router.get('/dashboard', (_req, res, next) => {
    try {
      const db = getDb();
      const business = db.get('SELECT * FROM businesses WHERE id = 1');
      const operatorRole = getActiveOperatorRole(db);

      const invAgg = db.get(
        `SELECT COUNT(*) AS totalCommodities,
                COALESCE(SUM(stock_qty * avg_rate), 0) AS totalInventoryValue,
                SUM(CASE WHEN stock_qty <= min_stock_threshold THEN 1 ELSE 0 END) AS lowStockCount
         FROM commodities WHERE is_active = 1`
      );

      const partyAgg = db.get(
        `SELECT COUNT(*) AS totalParties,
                COALESCE(SUM(CASE WHEN net_balance > 0 THEN net_balance ELSE 0 END), 0) AS totalReceivables,
                COALESCE(SUM(CASE WHEN net_balance < 0 THEN ABS(net_balance) ELSE 0 END), 0) AS totalPayables,
                COALESCE(SUM(CASE WHEN crates_balance > 0 THEN crates_balance ELSE 0 END), 0) AS cratesDue
         FROM parties WHERE is_active = 1`
      );

      const todayAgg = db.get(
        `SELECT
           COALESCE(SUM(CASE WHEN type = 'sale' AND status = 'confirmed' THEN total_amount ELSE 0 END), 0) AS todaySales,
           COALESCE(SUM(CASE WHEN type IN ('purchase', 'farmer_patti') AND status = 'confirmed' THEN total_amount ELSE 0 END), 0) AS todayPurchases,
           COUNT(CASE WHEN status = 'confirmed' AND type != 'reversal' THEN 1 END) AS todayTxCount
         FROM transactions
         WHERE date(transaction_date, 'localtime') = date('now', 'localtime')`
      );

      const todayCashAgg = db.get(
        `SELECT
           COALESCE(SUM(CASE WHEN direction = 'received' AND status = 'confirmed' THEN amount ELSE 0 END), 0) AS cashIn,
           COALESCE(SUM(CASE WHEN direction = 'made' AND status = 'confirmed' THEN amount ELSE 0 END), 0) AS cashOut
         FROM payments
         WHERE date(payment_date, 'localtime') = date('now', 'localtime')`
      );

      const ageingRows = computePartyAgeing(db);
      const overdueParties = ageingRows.filter((r) => r.overdueOver7 > 0);
      const overdueAmount = Math.round(overdueParties.reduce((s, r) => s + r.overdueOver7, 0) * 100) / 100;

      const recentTransactions = db.all(
        `SELECT t.*, p.name AS party_name, c.name AS commodity_name
         FROM transactions t
         LEFT JOIN parties p ON t.party_id = p.id
         LEFT JOIN commodities c ON t.commodity_id = c.id
         ORDER BY t.id DESC
         LIMIT 8`
      );

      const inventoryOverview = db.all(
        `SELECT id, name, hindi_name, base_unit, stock_qty, avg_rate, min_stock_threshold, bori_weight_kg,
                ROUND(stock_qty * avg_rate, 2) AS stock_value,
                CASE WHEN stock_qty <= min_stock_threshold THEN 1 ELSE 0 END AS is_low_stock
         FROM commodities
         WHERE is_active = 1
         ORDER BY stock_value DESC`
      );

      const activityChart = db.all(
        `SELECT date(transaction_date, 'localtime') AS day,
                COALESCE(SUM(CASE WHEN type = 'sale' AND status = 'confirmed' THEN total_amount ELSE 0 END), 0) AS sales,
                COALESCE(SUM(CASE WHEN type IN ('purchase', 'farmer_patti') AND status = 'confirmed' THEN total_amount ELSE 0 END), 0) AS purchases
         FROM transactions
         WHERE date(transaction_date, 'localtime') >= date('now', 'localtime', '-6 days')
         GROUP BY date(transaction_date, 'localtime')
         ORDER BY day ASC`
      );

      res.json({
        business,
        operatorRole,
        kpis: {
          totalInventoryValue: Math.round((invAgg?.totalInventoryValue || 0) * 100) / 100,
          totalReceivables: Math.round((partyAgg?.totalReceivables || 0) * 100) / 100,
          totalPayables: Math.round((partyAgg?.totalPayables || 0) * 100) / 100,
          todaySales: Math.round((todayAgg?.todaySales || 0) * 100) / 100,
          todayPurchases: Math.round((todayAgg?.todayPurchases || 0) * 100) / 100,
          todayCashInHand: Math.round(((todayCashAgg?.cashIn || 0) - (todayCashAgg?.cashOut || 0)) * 100) / 100,
          todayCashIn: Math.round((todayCashAgg?.cashIn || 0) * 100) / 100,
          todayCashOut: Math.round((todayCashAgg?.cashOut || 0) * 100) / 100,
          overdueAmount,
          overduePartiesCount: overdueParties.length,
          cratesDue: partyAgg?.cratesDue || 0,
          todayTxCount: todayAgg?.todayTxCount || 0,
          totalActiveParties: partyAgg?.totalParties || 0,
          totalCommodities: invAgg?.totalCommodities || 0,
          lowStockCount: invAgg?.lowStockCount || 0,
        },
        recentTransactions,
        inventoryOverview,
        activityChart,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports', (req, res, next) => {
    try {
      const db = getDb();
      const operatorRole = getActiveOperatorRole(db);
      const { from = null, to = null } = req.query;

      const conditions = ["status = 'confirmed'", "type != 'reversal'"];
      const params = [];
      if (from) {
        conditions.push("date(transaction_date, 'localtime') >= date(?)");
        params.push(from);
      }
      if (to) {
        conditions.push("date(transaction_date, 'localtime') <= date(?)");
        params.push(to);
      }
      const whereClause = conditions.join(' AND ');

      const summary = db.get(
        `SELECT
           COALESCE(SUM(CASE WHEN type = 'sale' THEN total_amount ELSE 0 END), 0) AS totalSales,
           COALESCE(SUM(CASE WHEN type IN ('purchase', 'farmer_patti') THEN total_amount ELSE 0 END), 0) AS totalPurchases,
           COALESCE(SUM(CASE WHEN type = 'payment_received' THEN total_amount ELSE 0 END), 0) AS totalPaymentsReceived,
           COALESCE(SUM(CASE WHEN type = 'payment_made' THEN total_amount ELSE 0 END), 0) AS totalPaymentsMade,
           COALESCE(SUM(arhat_amount), 0) AS totalArhatEarned,
           COALESCE(SUM(apmc_cess_amount), 0) AS totalApmcCess,
           COALESCE(SUM(hamali_amount + tulai_amount + bardan_amount), 0) AS totalHandlingCharges,
           COUNT(CASE WHEN type = 'sale' THEN 1 END) AS saleCount,
           COUNT(CASE WHEN type IN ('purchase', 'farmer_patti') THEN 1 END) AS purchaseCount,
           COUNT(*) AS totalCount
         FROM transactions WHERE ${whereClause}`,
        ...params
      );

      const dailySeries = db.all(
        `SELECT date(transaction_date, 'localtime') AS period,
                COALESCE(SUM(CASE WHEN type = 'sale' THEN total_amount ELSE 0 END), 0) AS sales,
                COALESCE(SUM(CASE WHEN type IN ('purchase', 'farmer_patti') THEN total_amount ELSE 0 END), 0) AS purchases
         FROM transactions
         WHERE ${whereClause}
         GROUP BY date(transaction_date, 'localtime')
         ORDER BY period ASC`,
        ...params
      );

      const monthlySeries = db.all(
        `SELECT strftime('%Y-%m', transaction_date, 'localtime') AS period,
                COALESCE(SUM(CASE WHEN type = 'sale' THEN total_amount ELSE 0 END), 0) AS sales,
                COALESCE(SUM(CASE WHEN type IN ('purchase', 'farmer_patti') THEN total_amount ELSE 0 END), 0) AS purchases
         FROM transactions
         WHERE ${whereClause}
         GROUP BY strftime('%Y-%m', transaction_date, 'localtime')
         ORDER BY period ASC`,
        ...params
      );

      const commodityStock = db.all(
        `SELECT id, name, hindi_name, stock_qty, base_unit, avg_rate, min_stock_threshold, bori_weight_kg,
                ROUND(stock_qty * avg_rate, 2) AS stock_value
         FROM commodities WHERE is_active = 1 ORDER BY stock_value DESC`
      );

      const partyBalances = db.all(
        `SELECT id, name, role, phone, whatsapp_number, net_balance, crates_balance, boris_balance,
                CASE WHEN net_balance > 0 THEN net_balance ELSE 0 END AS receivable,
                CASE WHEN net_balance < 0 THEN ABS(net_balance) ELSE 0 END AS payable
         FROM parties WHERE is_active = 1
         ORDER BY ABS(net_balance) DESC`
      );

      // Roznamcha (Daybook / Cashbook)
      const payConds = ["p.status = 'confirmed'"];
      const payParams = [];
      if (from) {
        payConds.push("date(p.payment_date, 'localtime') >= date(?)");
        payParams.push(from);
      }
      if (to) {
        payConds.push("date(p.payment_date, 'localtime') <= date(?)");
        payParams.push(to);
      }
      const roznamchaEntries = db.all(
        `SELECT p.*, pt.name AS party_name, t.receipt_number
         FROM payments p
         LEFT JOIN parties pt ON p.party_id = pt.id
         LEFT JOIN transactions t ON p.transaction_id = t.id
         WHERE ${payConds.join(' AND ')}
         ORDER BY p.payment_date DESC, p.id DESC
         LIMIT 100`,
        ...payParams
      );
      const cashInTotal = roznamchaEntries.filter((e) => e.direction === 'received').reduce((s, e) => s + Number(e.amount), 0);
      const cashOutTotal = roznamchaEntries.filter((e) => e.direction === 'made').reduce((s, e) => s + Number(e.amount), 0);

      // Wastage loss in period
      const wasteConds = ["m.movement_type IN ('wastage', 'moisture_cut')"];
      const wasteParams = [];
      if (from) {
        wasteConds.push("date(m.created_at, 'localtime') >= date(?)");
        wasteParams.push(from);
      }
      if (to) {
        wasteConds.push("date(m.created_at, 'localtime') <= date(?)");
        wasteParams.push(to);
      }
      const wasteAgg = db.get(
        `SELECT COALESCE(SUM(ABS(m.qty_change) * c.avg_rate), 0) AS wastageLoss
         FROM inventory_movements m
         JOIN commodities c ON m.commodity_id = c.id
         WHERE ${wasteConds.join(' AND ')}`,
        ...wasteParams
      );

      const grossMargin = Math.round((Number(summary.totalSales) - Number(summary.totalPurchases) + Number(summary.totalArhatEarned) - Number(wasteAgg?.wastageLoss || 0)) * 100) / 100;

      const profitAndLoss =
        operatorRole === 'owner'
          ? {
              restricted: false,
              grossSales: summary.totalSales,
              totalPurchases: summary.totalPurchases,
              arhatEarned: summary.totalArhatEarned,
              handlingCharges: summary.totalHandlingCharges,
              apmcCess: summary.totalApmcCess,
              wastageLoss: Math.round((wasteAgg?.wastageLoss || 0) * 100) / 100,
              netOperatingProfit: grossMargin,
            }
          : { restricted: true };

      res.json({
        operatorRole,
        summary,
        dailySeries,
        monthlySeries,
        commodityStock,
        partyBalances,
        roznamcha: {
          cashInTotal: Math.round(cashInTotal * 100) / 100,
          cashOutTotal: Math.round(cashOutTotal * 100) / 100,
          netCashFlow: Math.round((cashInTotal - cashOutTotal) * 100) / 100,
          entries: roznamchaEntries,
        },
        profitAndLoss,
        ageing: computePartyAgeing(db),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/settings', (_req, res, next) => {
    try {
      const db = getDb();
      const business = db.get('SELECT * FROM businesses WHERE id = 1');
      const rows = db.all('SELECT key, value FROM app_settings');
      const settings = {};
      for (const r of rows) settings[r.key] = r.value;
      // Never expose raw PINs in public response; return presence flag
      const safeSettings = { ...settings };
      delete safeSettings.owner_pin;
      delete safeSettings.munim_pin;
      res.json({
        business,
        settings: safeSettings,
        operatorRole: settings.active_operator_role || 'owner',
        supportedLanguages: SUPPORTED_LANGUAGES,
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/settings', (req, res, next) => {
    try {
      const db = getDb();
      assertOwnerRole(db, 'update business settings');
      const { business, settings } = req.body || {};

      db.transaction(() => {
        if (business) {
          if (!business.name || !String(business.name).trim()) {
            throw new AppError(400, 'INVALID_BUSINESS_NAME', 'Business name cannot be empty.');
          }
          db.run(
            `UPDATE businesses
             SET name = ?, owner_name = ?, mandi_name = ?, phone = ?, gst_number = ?, address = ?, upi_id = ?, upi_name = ?, updated_at = datetime('now')
             WHERE id = 1`,
            String(business.name).trim(),
            String(business.owner_name || '').trim(),
            String(business.mandi_name || '').trim(),
            String(business.phone || '').trim(),
            String(business.gst_number || '').trim(),
            String(business.address || '').trim(),
            String(business.upi_id || '').trim(),
            String(business.upi_name || business.name).trim()
          );
        }

        if (settings && typeof settings === 'object') {
          const allowedKeys = [
            'allow_negative_stock',
            'tts_enabled',
            'tts_lang',
            'preferred_language',
            'wispr_example_shortcut',
            'enable_mandi_charges_by_default',
            'default_arhat_pct',
            'default_hamali_per_bori',
            'default_tulai_fee',
            'default_bardan_fee',
            'default_apmc_cess_pct',
            'owner_pin',
            'munim_pin',
          ];
          for (const key of allowedKeys) {
            if (Object.hasOwn(settings, key) && settings[key] !== undefined && settings[key] !== '') {
              db.run(
                `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
                key,
                String(settings[key])
              );
            }
          }
        }
      });

      const updatedBusiness = db.get('SELECT * FROM businesses WHERE id = 1');
      const rows = db.all('SELECT key, value FROM app_settings');
      const updatedSettings = {};
      for (const r of rows) updatedSettings[r.key] = r.value;
      delete updatedSettings.owner_pin;
      delete updatedSettings.munim_pin;
      res.json({ business: updatedBusiness, settings: updatedSettings });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/switch-role', (req, res, next) => {
    try {
      const db = getDb();
      const { targetRole, pin = '' } = req.body || {};
      if (!['owner', 'munim'].includes(targetRole)) {
        throw new AppError(400, 'INVALID_ROLE', 'Role must be owner or munim.');
      }

      if (targetRole === 'owner') {
        const storedPinRow = db.get("SELECT value FROM app_settings WHERE key = 'owner_pin'");
        const storedPin = storedPinRow?.value || '0000';
        if (String(pin).trim() !== storedPin) {
          throw new AppError(403, 'INVALID_PIN', 'Incorrect Owner PIN. (Default demo PIN: 0000)');
        }
      }

      db.run(
        `INSERT INTO app_settings (key, value, updated_at) VALUES ('active_operator_role', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
        targetRole
      );
      db.run(
        `INSERT INTO audit_logs (business_id, entity_type, entity_id, action, actor, source, summary)
         VALUES (1, 'auth', NULL, 'role_switched', ?, 'manual', ?)`,
        targetRole,
        `Operator mode switched to ${targetRole.toUpperCase()}`
      );

      res.json({ operatorRole: targetRole });
    } catch (err) {
      next(err);
    }
  });

  router.get('/backup/export', (_req, res, next) => {
    try {
      const db = getDb();
      assertOwnerRole(db, 'export full business backup');

      const payload = {
        exportedAt: new Date().toISOString(),
        business: db.get('SELECT * FROM businesses WHERE id = 1'),
        parties: db.all('SELECT * FROM parties'),
        commodities: db.all('SELECT * FROM commodities'),
        lots: db.all('SELECT * FROM lots'),
        transactions: db.all('SELECT * FROM transactions'),
        payments: db.all('SELECT * FROM payments'),
        containerMovements: db.all('SELECT * FROM container_movements'),
        inventoryMovements: db.all('SELECT * FROM inventory_movements'),
        auditLogs: db.all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 500'),
      };
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  router.get('/audit-logs', (req, res, next) => {
    try {
      const db = getDb();
      const limit = Math.min(100, Number.parseInt(req.query.limit || '30', 10));
      const logs = db.all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?', limit);
      res.json({ logs });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
