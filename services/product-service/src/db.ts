import sqlite3 from 'sqlite3';
import path from 'path';
import fs from 'fs';

const dbDir = path.resolve(__dirname, '../data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = process.env.PRODUCT_DB_PATH || path.join(dbDir, 'products.db');
export const db = new sqlite3.Database(dbPath);

export function initProductDb(): Promise<void> {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Categories Table
      db.run(`
        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          name TEXT UNIQUE NOT NULL,
          slug TEXT UNIQUE NOT NULL,
          description TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Products Table
      db.run(`
        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT NOT NULL,
          description TEXT NOT NULL,
          price REAL NOT NULL,
          currency TEXT NOT NULL DEFAULT 'USD',
          sku TEXT UNIQUE NOT NULL,
          stock INTEGER NOT NULL DEFAULT 0,
          image_url TEXT,
          category_id TEXT NOT NULL,
          tags TEXT,
          is_active INTEGER DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (category_id) REFERENCES categories(id)
        )
      `);

      // Create indexes for fast catalog searches
      db.run(`CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_products_price ON products(price)`);
      db.run(`CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku)`, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  });
}
