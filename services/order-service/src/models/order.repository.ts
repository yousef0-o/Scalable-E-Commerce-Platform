import { db } from '../db';
import { v4 as uuidv4 } from 'uuid';
import { OrderDTO, OrderItemDTO, OrderStatus, ShippingAddress } from '@ecommerce/shared';

export class OrderRepository {
  static async createOrder(order: {
    id: string;
    userId: string;
    status: OrderStatus;
    items: { productId: string; productName: string; price: number; quantity: number }[];
    totalAmount: number;
    currency?: string;
    shippingAddress: ShippingAddress;
    notes?: string;
  }): Promise<OrderDTO> {
    const now = new Date().toISOString();
    const currency = order.currency || 'USD';

    return new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run('BEGIN TRANSACTION');

        // Insert Order
        db.run(
          `INSERT INTO orders (id, user_id, status, total_amount, currency, shipping_street, shipping_city, shipping_state, shipping_postal_code, shipping_country, notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            order.id,
            order.userId,
            order.status,
            order.totalAmount,
            currency,
            order.shippingAddress.street,
            order.shippingAddress.city,
            order.shippingAddress.state,
            order.shippingAddress.postalCode,
            order.shippingAddress.country,
            order.notes || null,
            now,
            now,
          ]
        );

        const orderItems: OrderItemDTO[] = [];

        // Insert Items
        for (const item of order.items) {
          const itemId = uuidv4();
          const subtotal = Number((item.price * item.quantity).toFixed(2));
          orderItems.push({
            id: itemId,
            productId: item.productId,
            productName: item.productName,
            price: item.price,
            quantity: item.quantity,
            subtotal,
          });

          db.run(
            `INSERT INTO order_items (id, order_id, product_id, product_name, price, quantity, subtotal)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [itemId, order.id, item.productId, item.productName, item.price, item.quantity, subtotal]
          );
        }

        // Insert Status History
        db.run(
          `INSERT INTO order_status_history (id, order_id, old_status, new_status, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [uuidv4(), order.id, null, order.status, 'Order created', now]
        );

        db.run('COMMIT', (err) => {
          if (err) return reject(err);

          const result: OrderDTO = {
            id: order.id,
            userId: order.userId,
            status: order.status,
            items: orderItems,
            totalAmount: order.totalAmount,
            currency,
            shippingAddress: order.shippingAddress,
            notes: order.notes,
            createdAt: now,
            updatedAt: now,
          };
          resolve(result);
        });
      });
    });
  }

  static async findById(id: string): Promise<OrderDTO | null> {
    return new Promise((resolve, reject) => {
      db.get(`SELECT * FROM orders WHERE id = ?`, [id], (err, row: any) => {
        if (err) return reject(err);
        if (!row) return resolve(null);

        db.all(`SELECT * FROM order_items WHERE order_id = ?`, [id], (itemErr, itemRows: any[]) => {
          if (itemErr) return reject(itemErr);

          const items: OrderItemDTO[] = (itemRows || []).map(r => ({
            id: r.id,
            productId: r.product_id,
            productName: r.product_name,
            price: Number(r.price),
            quantity: Number(r.quantity),
            subtotal: Number(r.subtotal),
          }));

          const order: OrderDTO = {
            id: row.id,
            userId: row.user_id,
            status: row.status as OrderStatus,
            items,
            totalAmount: Number(row.total_amount),
            currency: row.currency,
            shippingAddress: {
              street: row.shipping_street,
              city: row.shipping_city,
              state: row.shipping_state,
              postalCode: row.shipping_postal_code,
              country: row.shipping_country,
            },
            paymentId: row.payment_id || undefined,
            trackingNumber: row.tracking_number || undefined,
            notes: row.notes || undefined,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          };

          resolve(order);
        });
      });
    });
  }

  static async findByUserId(userId?: string): Promise<OrderDTO[]> {
    return new Promise((resolve, reject) => {
      const query = userId
        ? `SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC`
        : `SELECT * FROM orders ORDER BY created_at DESC`;
      const params = userId ? [userId] : [];

      db.all(query, params, async (err, rows: any[]) => {
        if (err) return reject(err);
        if (!rows || rows.length === 0) return resolve([]);

        const orders: OrderDTO[] = [];
        for (const row of rows) {
          const itemRows: any[] = await new Promise((res, rej) => {
            db.all(`SELECT * FROM order_items WHERE order_id = ?`, [row.id], (iErr, iRows) => {
              if (iErr) rej(iErr);
              else res(iRows || []);
            });
          });

          orders.push({
            id: row.id,
            userId: row.user_id,
            status: row.status as OrderStatus,
            items: itemRows.map(r => ({
              id: r.id,
              productId: r.product_id,
              productName: r.product_name,
              price: Number(r.price),
              quantity: Number(r.quantity),
              subtotal: Number(r.subtotal),
            })),
            totalAmount: Number(row.total_amount),
            currency: row.currency,
            shippingAddress: {
              street: row.shipping_street,
              city: row.shipping_city,
              state: row.shipping_state,
              postalCode: row.shipping_postal_code,
              country: row.shipping_country,
            },
            paymentId: row.payment_id || undefined,
            trackingNumber: row.tracking_number || undefined,
            notes: row.notes || undefined,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          });
        }

        resolve(orders);
      });
    });
  }

  static async updateStatus(
    id: string,
    newStatus: OrderStatus,
    options?: { paymentId?: string; trackingNumber?: string; notes?: string }
  ): Promise<OrderDTO | null> {
    const existing = await this.findById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const paymentId = options?.paymentId ?? existing.paymentId;
    const trackingNumber = options?.trackingNumber ?? existing.trackingNumber;

    return new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run('BEGIN TRANSACTION');

        db.run(
          `UPDATE orders SET status = ?, payment_id = ?, tracking_number = ?, updated_at = ? WHERE id = ?`,
          [newStatus, paymentId || null, trackingNumber || null, now, id]
        );

        db.run(
          `INSERT INTO order_status_history (id, order_id, old_status, new_status, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [uuidv4(), id, existing.status, newStatus, options?.notes || `Status changed to ${newStatus}`, now]
        );

        db.run('COMMIT', async (err) => {
          if (err) return reject(err);
          const updated = await this.findById(id);
          resolve(updated);
        });
      });
    });
  }
}
