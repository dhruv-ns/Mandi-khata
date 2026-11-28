import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config/env.js';
import { initializeSchema } from './schema.js';
import { seedDatabase } from './seed.js';

function normalizeRow(row) {
  if (!row || typeof row !== 'object') return row;
  return { ...row };
}

export class DatabaseClient {
  constructor(dbPath = config.dbPath) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.raw = new DatabaseSync(dbPath);
    this.raw.exec('PRAGMA foreign_keys = ON;');
    if (dbPath !== ':memory:') {
      this.raw.exec('PRAGMA journal_mode = WAL;');
    }
    this.raw.exec('PRAGMA busy_timeout = 5000;');
  }

  exec(sql) {
    return this.raw.exec(sql);
  }

  get(sql, ...params) {
    const stmt = this.raw.prepare(sql);
    const row = stmt.get(...params);
    return row ? normalizeRow(row) : null;
  }

  all(sql, ...params) {
    const stmt = this.raw.prepare(sql);
    return stmt.all(...params).map(normalizeRow);
  }

  run(sql, ...params) {
    const stmt = this.raw.prepare(sql);
    return stmt.run(...params);
  }

  transaction(fn) {
    this.raw.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn(this);
      this.raw.exec('COMMIT;');
      return result;
    } catch (error) {
      try {
        this.raw.exec('ROLLBACK;');
      } catch {
        // Ignore rollback errors if transaction already aborted
      }
      throw error;
    }
  }

  close() {
    this.raw.close();
  }
}

let sharedDb = null;

export function getDb() {
  if (!sharedDb) {
    sharedDb = createDatabase(config.dbPath, { seed: true });
  }
  return sharedDb;
}

export function createDatabase(dbPath = ':memory:', options = { seed: false }) {
  const db = new DatabaseClient(dbPath);
  initializeSchema(db);
  if (options.seed) {
    seedDatabase(db);
  }
  return db;
}

export function closeDb() {
  if (sharedDb) {
    sharedDb.close();
    sharedDb = null;
  }
}

