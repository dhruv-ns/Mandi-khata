function ensureColumn(db, table, column, definition) {
  const cols = db.all(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initializeSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS businesses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      owner_name TEXT DEFAULT '',
      mandi_name TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      gst_number TEXT DEFAULT '',
      address TEXT DEFAULT '',
      upi_id TEXT DEFAULT '',
      upi_name TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS parties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      aliases TEXT NOT NULL DEFAULT '[]',
      role TEXT NOT NULL CHECK (role IN ('customer', 'supplier', 'both', 'farmer')) DEFAULT 'customer',
      phone TEXT DEFAULT '',
      whatsapp_number TEXT DEFAULT '',
      address TEXT DEFAULT '',
      opening_balance REAL NOT NULL DEFAULT 0,
      net_balance REAL NOT NULL DEFAULT 0,
      credit_limit REAL NOT NULL DEFAULT 0,
      crates_balance INTEGER NOT NULL DEFAULT 0,
      boris_balance INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_parties_business_name ON parties(business_id, name);
    CREATE INDEX IF NOT EXISTS idx_parties_role ON parties(role);

    CREATE TABLE IF NOT EXISTS commodities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      hindi_name TEXT DEFAULT '',
      aliases TEXT NOT NULL DEFAULT '[]',
      base_unit TEXT NOT NULL CHECK (base_unit IN ('kg', 'piece')) DEFAULT 'kg',
      default_unit TEXT NOT NULL DEFAULT 'kg',
      bori_weight_kg REAL DEFAULT NULL,
      stock_qty REAL NOT NULL DEFAULT 0,
      avg_rate REAL NOT NULL DEFAULT 0,
      min_stock_threshold REAL NOT NULL DEFAULT 50,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      UNIQUE(business_id, name)
    );

    CREATE INDEX IF NOT EXISTS idx_commodities_business_name ON commodities(business_id, name);

    CREATE TABLE IF NOT EXISTS lots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL DEFAULT 1,
      lot_number TEXT NOT NULL UNIQUE,
      commodity_id INTEGER NOT NULL,
      supplier_party_id INTEGER DEFAULT NULL,
      vehicle_number TEXT DEFAULT '',
      driver_name TEXT DEFAULT '',
      initial_qty REAL NOT NULL DEFAULT 0,
      remaining_qty REAL NOT NULL DEFAULT 0,
      wastage_qty REAL NOT NULL DEFAULT 0,
      moisture_cut_pct REAL NOT NULL DEFAULT 0,
      rate REAL NOT NULL DEFAULT 0,
      arrival_date TEXT NOT NULL DEFAULT (datetime('now')),
      notes TEXT DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('active', 'exhausted')) DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (commodity_id) REFERENCES commodities(id) ON DELETE CASCADE,
      FOREIGN KEY (supplier_party_id) REFERENCES parties(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_lots_commodity ON lots(commodity_id, status);

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_number TEXT NOT NULL UNIQUE,
      business_id INTEGER NOT NULL DEFAULT 1,
      party_id INTEGER DEFAULT NULL,
      commodity_id INTEGER DEFAULT NULL,
      type TEXT NOT NULL CHECK (type IN (
        'sale',
        'purchase',
        'payment_received',
        'payment_made',
        'stock_received',
        'farmer_patti',
        'reversal'
      )),
      direction TEXT NOT NULL CHECK (direction IN ('in', 'out', 'neutral')) DEFAULT 'neutral',
      quantity REAL NOT NULL DEFAULT 0,
      unit TEXT DEFAULT 'kg',
      normalized_qty REAL NOT NULL DEFAULT 0,
      rate REAL NOT NULL DEFAULT 0,
      rate_unit TEXT DEFAULT 'kg',
      subtotal_amount REAL NOT NULL DEFAULT 0,
      arhat_pct REAL NOT NULL DEFAULT 0,
      arhat_amount REAL NOT NULL DEFAULT 0,
      hamali_amount REAL NOT NULL DEFAULT 0,
      tulai_amount REAL NOT NULL DEFAULT 0,
      bardan_amount REAL NOT NULL DEFAULT 0,
      apmc_cess_pct REAL NOT NULL DEFAULT 0,
      apmc_cess_amount REAL NOT NULL DEFAULT 0,
      peshgi_deducted REAL NOT NULL DEFAULT 0,
      total_charges REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      remaining_amount REAL NOT NULL DEFAULT 0,
      payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'credit', 'partial', 'na')) DEFAULT 'credit',
      source TEXT NOT NULL CHECK (source IN ('voice', 'text', 'manual', 'system', 'offline_sync')) DEFAULT 'text',
      original_transcript TEXT DEFAULT '',
      lot_number TEXT DEFAULT '',
      vehicle_number TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by_role TEXT NOT NULL DEFAULT 'owner',
      status TEXT NOT NULL CHECK (status IN ('confirmed', 'reversed')) DEFAULT 'confirmed',
      reversal_of_id INTEGER DEFAULT NULL,
      idempotency_key TEXT DEFAULT NULL UNIQUE,
      transaction_date TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (party_id) REFERENCES parties(id) ON DELETE SET NULL,
      FOREIGN KEY (commodity_id) REFERENCES commodities(id) ON DELETE SET NULL,
      FOREIGN KEY (reversal_of_id) REFERENCES transactions(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_party ON transactions(party_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_commodity ON transactions(commodity_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_type_status ON transactions(type, status);

    CREATE TABLE IF NOT EXISTS transaction_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id INTEGER NOT NULL,
      commodity_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      normalized_qty REAL NOT NULL,
      rate REAL NOT NULL,
      rate_unit TEXT NOT NULL DEFAULT 'kg',
      line_total REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
      FOREIGN KEY (commodity_id) REFERENCES commodities(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_transaction_items_tx ON transaction_items(transaction_id);

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL DEFAULT 1,
      transaction_id INTEGER DEFAULT NULL,
      party_id INTEGER NOT NULL,
      direction TEXT NOT NULL CHECK (direction IN ('received', 'made')),
      amount REAL NOT NULL CHECK (amount > 0),
      mode TEXT NOT NULL DEFAULT 'cash',
      notes TEXT DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('confirmed', 'reversed')) DEFAULT 'confirmed',
      payment_date TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
      FOREIGN KEY (party_id) REFERENCES parties(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_payments_party ON payments(party_id);

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL DEFAULT 1,
      commodity_id INTEGER NOT NULL,
      transaction_id INTEGER DEFAULT NULL,
      movement_type TEXT NOT NULL CHECK (movement_type IN (
        'sale', 'purchase', 'stock_received', 'farmer_patti', 'adjustment', 'wastage', 'moisture_cut', 'reversal'
      )),
      qty_change REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'kg',
      stock_before REAL NOT NULL,
      stock_after REAL NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (commodity_id) REFERENCES commodities(id) ON DELETE CASCADE,
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_inv_movements_commodity ON inventory_movements(commodity_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS container_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL DEFAULT 1,
      party_id INTEGER NOT NULL,
      transaction_id INTEGER DEFAULT NULL,
      container_type TEXT NOT NULL CHECK (container_type IN ('crate', 'bori')),
      direction TEXT NOT NULL CHECK (direction IN ('issued', 'returned')),
      qty INTEGER NOT NULL CHECK (qty > 0),
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (party_id) REFERENCES parties(id) ON DELETE CASCADE,
      FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_container_party ON container_movements(party_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      business_id INTEGER NOT NULL DEFAULT 1,
      entity_type TEXT NOT NULL,
      entity_id INTEGER DEFAULT NULL,
      action TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT 'trader',
      source TEXT NOT NULL DEFAULT 'system',
      summary TEXT NOT NULL,
      details TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pending_drafts (
      id TEXT PRIMARY KEY,
      business_id INTEGER NOT NULL DEFAULT 1,
      intent TEXT NOT NULL,
      payload TEXT NOT NULL,
      original_transcript TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'text',
      status TEXT NOT NULL CHECK (status IN ('pending', 'committed', 'cancelled')) DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe idempotent column migrations for pre-existing SQLite databases
  ensureColumn(db, 'businesses', 'upi_id', "TEXT DEFAULT ''");
  ensureColumn(db, 'businesses', 'upi_name', "TEXT DEFAULT ''");

  ensureColumn(db, 'parties', 'credit_limit', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'parties', 'crates_balance', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'parties', 'boris_balance', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn(db, 'transactions', 'subtotal_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'arhat_pct', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'arhat_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'hamali_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'tulai_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'bardan_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'apmc_cess_pct', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'apmc_cess_amount', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'peshgi_deducted', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'total_charges', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'transactions', 'lot_number', "TEXT DEFAULT ''");
  ensureColumn(db, 'transactions', 'vehicle_number', "TEXT DEFAULT ''");
  ensureColumn(db, 'transactions', 'created_by_role', "TEXT NOT NULL DEFAULT 'owner'");
}
