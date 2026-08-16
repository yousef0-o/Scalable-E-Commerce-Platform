import sqlite3 from 'sqlite3';
import path from 'path';
import fs from 'fs';

const dbDir = path.resolve(__dirname, '../data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = process.env.PAYMENT_DB_PATH || path.join(dbDir, 'payments.db');
export const db = new sqlite3.Database(dbPath);

export function initPaymentDb(): Promise<void> {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Payments Table
      db.run(`
        CREATE TABLE IF NOT EXISTS payments (
          id TEXT PRIMARY KEY,
          order_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          amount REAL NOT NULL,
          currency TEXT NOT NULL DEFAULT 'USD',
          method TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'PENDING',
          transaction_id TEXT NOT NULL,
          idempotency_key TEXT UNIQUE,
          error_message TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Idempotency Keys Table
      db.run(`
        CREATE TABLE IF NOT EXISTS idempotency_keys (
          idempotency_key TEXT PRIMARY KEY,
          payment_id TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (payment_id) REFERENCES payments(id)
        )
      `);

      // Refunds Table
      db.run(`
        CREATE TABLE IF NOT EXISTS refunds (
          id TEXT PRIMARY KEY,
          payment_id TEXT NOT NULL,
          amount REAL NOT NULL,
          reason TEXT,
          status TEXT NOT NULL DEFAULT 'SUCCEEDED',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (payment_id) REFERENCES payments(id)
        )
      `, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  });
}
