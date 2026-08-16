import { db } from '../db';
import { PaymentDTO, PaymentMethod, PaymentStatus } from '@ecommerce/shared';

export interface PaymentRecord {
  id: string;
  order_id: string;
  user_id: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  transaction_id: string;
  idempotency_key?: string;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

export class PaymentRepository {
  static async findById(id: string): Promise<PaymentDTO | null> {
    return new Promise((resolve, reject) => {
      db.get(`SELECT * FROM payments WHERE id = ?`, [id], (err, row: any) => {
        if (err) return reject(err);
        if (!row) return resolve(null);
        resolve({
          id: row.id,
          orderId: row.order_id,
          userId: row.user_id,
          amount: Number(row.amount),
          currency: row.currency,
          method: row.method as PaymentMethod,
          status: row.status as PaymentStatus,
          transactionId: row.transaction_id,
          idempotencyKey: row.idempotency_key || undefined,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        });
      });
    });
  }

  static async findByOrderId(orderId: string): Promise<PaymentDTO | null> {
    return new Promise((resolve, reject) => {
      db.get(`SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1`, [orderId], (err, row: any) => {
        if (err) return reject(err);
        if (!row) return resolve(null);
        resolve({
          id: row.id,
          orderId: row.order_id,
          userId: row.user_id,
          amount: Number(row.amount),
          currency: row.currency,
          method: row.method as PaymentMethod,
          status: row.status as PaymentStatus,
          transactionId: row.transaction_id,
          idempotencyKey: row.idempotency_key || undefined,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        });
      });
    });
  }

  static async findByIdempotencyKey(key: string): Promise<PaymentDTO | null> {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT p.* FROM payments p
        JOIN idempotency_keys ik ON ik.payment_id = p.id
        WHERE ik.idempotency_key = ?
      `;
      db.get(query, [key], (err, row: any) => {
        if (err) return reject(err);
        if (!row) return resolve(null);
        resolve({
          id: row.id,
          orderId: row.order_id,
          userId: row.user_id,
          amount: Number(row.amount),
          currency: row.currency,
          method: row.method as PaymentMethod,
          status: row.status as PaymentStatus,
          transactionId: row.transaction_id,
          idempotencyKey: row.idempotency_key || undefined,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        });
      });
    });
  }

  static async createPayment(payment: {
    id: string;
    orderId: string;
    userId: string;
    amount: number;
    currency?: string;
    method: PaymentMethod;
    status: PaymentStatus;
    transactionId: string;
    idempotencyKey?: string;
    errorMessage?: string;
  }): Promise<PaymentDTO> {
    const now = new Date().toISOString();
    const currency = payment.currency || 'USD';

    return new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run('BEGIN TRANSACTION');

        db.run(
          `INSERT INTO payments (id, order_id, user_id, amount, currency, method, status, transaction_id, idempotency_key, error_message, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            payment.id,
            payment.orderId,
            payment.userId,
            payment.amount,
            currency,
            payment.method,
            payment.status,
            payment.transactionId,
            payment.idempotencyKey || null,
            payment.errorMessage || null,
            now,
            now,
          ]
        );

        if (payment.idempotencyKey) {
          db.run(
            `INSERT INTO idempotency_keys (idempotency_key, payment_id, created_at) VALUES (?, ?, ?)`,
            [payment.idempotencyKey, payment.id, now]
          );
        }

        db.run('COMMIT', (err) => {
          if (err) return reject(err);
          resolve({
            id: payment.id,
            orderId: payment.orderId,
            userId: payment.userId,
            amount: payment.amount,
            currency,
            method: payment.method,
            status: payment.status,
            transactionId: payment.transactionId,
            idempotencyKey: payment.idempotencyKey,
            createdAt: now,
            updatedAt: now,
          });
        });
      });
    });
  }

  static async recordRefund(refund: {
    id: string;
    paymentId: string;
    amount: number;
    reason?: string;
  }): Promise<void> {
    const now = new Date().toISOString();
    return new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run('BEGIN TRANSACTION');

        db.run(
          `INSERT INTO refunds (id, payment_id, amount, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
          [refund.id, refund.paymentId, refund.amount, refund.reason || null, 'SUCCEEDED', now]
        );

        db.run(
          `UPDATE payments SET status = 'REFUNDED', updated_at = ? WHERE id = ?`,
          [now, refund.paymentId]
        );

        db.run('COMMIT', (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }
}
