import { db } from '../db';
import { ProductDTO, CategoryDTO, StockReservationItem } from '@ecommerce/shared';

// Fast In-Memory cache for high-throughput reads (backed by TTL)
class CatalogCache {
  private cache = new Map<string, { data: any; expiry: number }>();
  private defaultTTL = 60 * 1000; // 60 seconds

  get<T>(key: string): T | null {
    const item = this.cache.get(key);
    if (!item) return null;
    if (Date.now() > item.expiry) {
      this.cache.delete(key);
      return null;
    }
    return item.data as T;
  }

  set(key: string, data: any, ttlMs: number = this.defaultTTL): void {
    this.cache.set(key, { data, expiry: Date.now() + ttlMs });
  }

  invalidate(pattern?: string): void {
    if (!pattern) {
      this.cache.clear();
      return;
    }
    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        this.cache.delete(key);
      }
    }
  }
}

export const catalogCache = new CatalogCache();

export class ProductRepository {
  // Category Operations
  static async getAllCategories(): Promise<CategoryDTO[]> {
    const cacheKey = 'categories:all';
    const cached = catalogCache.get<CategoryDTO[]>(cacheKey);
    if (cached) return cached;

    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM categories ORDER BY name ASC`, [], (err, rows: any[]) => {
        if (err) return reject(err);
        const categories = (rows || []).map(r => ({
          id: r.id,
          name: r.name,
          slug: r.slug,
          description: r.description,
        }));
        catalogCache.set(cacheKey, categories, 120 * 1000);
        resolve(categories);
      });
    });
  }

  static async findCategoryById(id: string): Promise<CategoryDTO | null> {
    return new Promise((resolve, reject) => {
      db.get(`SELECT * FROM categories WHERE id = ?`, [id], (err, row: any) => {
        if (err) return reject(err);
        if (!row) return resolve(null);
        resolve({
          id: row.id,
          name: row.name,
          slug: row.slug,
          description: row.description,
        });
      });
    });
  }

  static async createCategory(category: CategoryDTO): Promise<CategoryDTO> {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO categories (id, name, slug, description) VALUES (?, ?, ?, ?)`,
        [category.id, category.name, category.slug, category.description || null],
        (err) => {
          if (err) return reject(err);
          catalogCache.invalidate('categories');
          resolve(category);
        }
      );
    });
  }

  // Product Operations
  static async findProducts(options: {
    search?: string;
    categoryId?: string;
    minPrice?: number;
    maxPrice?: number;
    inStock?: boolean;
    sort?: 'price_asc' | 'price_desc' | 'newest';
    page?: number;
    limit?: number;
  }): Promise<{ products: ProductDTO[]; total: number }> {
    const { search, categoryId, minPrice, maxPrice, inStock, sort = 'newest', page = 1, limit = 20 } = options;
    const offset = (page - 1) * limit;

    let whereClauses: string[] = ['p.is_active = 1'];
    let params: any[] = [];

    if (search) {
      whereClauses.push('(LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.tags) LIKE ?)');
      const searchPattern = `%${search.toLowerCase()}%`;
      params.push(searchPattern, searchPattern, searchPattern);
    }

    if (categoryId) {
      whereClauses.push('p.category_id = ?');
      params.push(categoryId);
    }

    if (minPrice !== undefined) {
      whereClauses.push('p.price >= ?');
      params.push(minPrice);
    }

    if (maxPrice !== undefined) {
      whereClauses.push('p.price <= ?');
      params.push(maxPrice);
    }

    if (inStock) {
      whereClauses.push('p.stock > 0');
    }

    const whereStr = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    let orderBy = 'p.created_at DESC';
    if (sort === 'price_asc') orderBy = 'p.price ASC';
    if (sort === 'price_desc') orderBy = 'p.price DESC';

    return new Promise((resolve, reject) => {
      db.get(`SELECT COUNT(*) as count FROM products p ${whereStr}`, params, (err, countRow: any) => {
        if (err) return reject(err);
        const total = countRow?.count || 0;

        const query = `
          SELECT p.*, c.name as category_name, c.slug as category_slug
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          ${whereStr}
          ORDER BY ${orderBy}
          LIMIT ? OFFSET ?
        `;

        db.all(query, [...params, limit, offset], (err, rows: any[]) => {
          if (err) return reject(err);

          const products: ProductDTO[] = (rows || []).map(r => ({
            id: r.id,
            name: r.name,
            slug: r.slug,
            description: r.description,
            price: Number(r.price),
            currency: r.currency,
            sku: r.sku,
            stock: Number(r.stock),
            imageUrl: r.image_url,
            categoryId: r.category_id,
            category: r.category_name ? { id: r.category_id, name: r.category_name, slug: r.category_slug } : undefined,
            tags: r.tags ? JSON.parse(r.tags) : [],
            isActive: Boolean(r.is_active),
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          }));

          resolve({ products, total });
        });
      });
    });
  }

  static async findById(id: string): Promise<ProductDTO | null> {
    const cacheKey = `product:${id}`;
    const cached = catalogCache.get<ProductDTO>(cacheKey);
    if (cached) return cached;

    return new Promise((resolve, reject) => {
      const query = `
        SELECT p.*, c.name as category_name, c.slug as category_slug
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE p.id = ?
      `;

      db.get(query, [id], (err, r: any) => {
        if (err) return reject(err);
        if (!r) return resolve(null);

        const product: ProductDTO = {
          id: r.id,
          name: r.name,
          slug: r.slug,
          description: r.description,
          price: Number(r.price),
          currency: r.currency,
          sku: r.sku,
          stock: Number(r.stock),
          imageUrl: r.image_url,
          categoryId: r.category_id,
          category: r.category_name ? { id: r.category_id, name: r.category_name, slug: r.category_slug } : undefined,
          tags: r.tags ? JSON.parse(r.tags) : [],
          isActive: Boolean(r.is_active),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };

        catalogCache.set(cacheKey, product, 60 * 1000);
        resolve(product);
      });
    });
  }

  static async createProduct(product: ProductDTO): Promise<ProductDTO> {
    return new Promise((resolve, reject) => {
      const tagsStr = product.tags ? JSON.stringify(product.tags) : '[]';
      db.run(
        `INSERT INTO products (id, name, slug, description, price, currency, sku, stock, image_url, category_id, tags, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          product.id,
          product.name,
          product.slug,
          product.description,
          product.price,
          product.currency || 'USD',
          product.sku,
          product.stock,
          product.imageUrl || null,
          product.categoryId,
          tagsStr,
          product.isActive ? 1 : 0,
          product.createdAt,
          product.updatedAt,
        ],
        (err) => {
          if (err) return reject(err);
          catalogCache.invalidate();
          resolve(product);
        }
      );
    });
  }

  static async updateProduct(id: string, updates: Partial<ProductDTO>): Promise<ProductDTO | null> {
    const existing = await this.findById(id);
    if (!existing) return null;

    const name = updates.name ?? existing.name;
    const description = updates.description ?? existing.description;
    const price = updates.price !== undefined ? updates.price : existing.price;
    const stock = updates.stock !== undefined ? updates.stock : existing.stock;
    const imageUrl = updates.imageUrl !== undefined ? updates.imageUrl : existing.imageUrl;
    const categoryId = updates.categoryId ?? existing.categoryId;
    const tags = updates.tags ? JSON.stringify(updates.tags) : JSON.stringify(existing.tags || []);
    const updatedAt = new Date().toISOString();

    return new Promise((resolve, reject) => {
      db.run(
        `UPDATE products SET name = ?, description = ?, price = ?, stock = ?, image_url = ?, category_id = ?, tags = ?, updated_at = ? WHERE id = ?`,
        [name, description, price, stock, imageUrl || null, categoryId, tags, updatedAt, id],
        (err) => {
          if (err) return reject(err);
          catalogCache.invalidate(`product:${id}`);
          catalogCache.invalidate('products');
          this.findById(id).then(p => resolve(p));
        }
      );
    });
  }

  // Atomic Stock Reservation for Orders
  static async reserveStock(items: StockReservationItem[]): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      db.serialize(() => {
        db.run('BEGIN TRANSACTION');

        let failed = false;
        let errorMessage = '';

        for (const item of items) {
          db.get('SELECT stock, name FROM products WHERE id = ?', [item.productId], (err, row: any) => {
            if (err || !row) {
              failed = true;
              errorMessage = `Product not found: ${item.productId}`;
            } else if (row.stock < item.quantity) {
              failed = true;
              errorMessage = `Insufficient stock for product '${row.name}'. Available: ${row.stock}, Requested: ${item.quantity}`;
            }
          });
        }

        // Final check and commit/rollback
        db.get('SELECT 1', [], () => {
          if (failed) {
            db.run('ROLLBACK', () => {
              resolve({ success: false, error: errorMessage });
            });
          } else {
            for (const item of items) {
              db.run('UPDATE products SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [item.quantity, item.productId]);
            }
            db.run('COMMIT', (err) => {
              catalogCache.invalidate();
              if (err) {
                resolve({ success: false, error: err.message });
              } else {
                resolve({ success: true });
              }
            });
          }
        });
      });
    });
  }

  // Stock Release (e.g. upon order cancellation or payment failure)
  static async releaseStock(items: StockReservationItem[]): Promise<void> {
    return new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run('BEGIN TRANSACTION');
        for (const item of items) {
          db.run('UPDATE products SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [item.quantity, item.productId]);
        }
        db.run('COMMIT', (err) => {
          catalogCache.invalidate();
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }
}
