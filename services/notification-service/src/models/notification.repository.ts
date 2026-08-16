import { db } from '../db';
import { NotificationLogDTO, NotificationChannel, NotificationType } from '@ecommerce/shared';

export class NotificationRepository {
  static async logNotification(log: {
    id: string;
    userId: string;
    recipient: string;
    channel: NotificationChannel;
    type: NotificationType;
    subject: string;
    body: string;
    status: 'SENT' | 'FAILED';
    metadata?: Record<string, unknown>;
  }): Promise<NotificationLogDTO> {
    const now = new Date().toISOString();
    const metaStr = log.metadata ? JSON.stringify(log.metadata) : null;

    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO notification_logs (id, user_id, recipient, channel, type, subject, body, status, metadata, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          log.id,
          log.userId,
          log.recipient,
          log.channel,
          log.type,
          log.subject,
          log.body,
          log.status,
          metaStr,
          now,
        ],
        (err) => {
          if (err) return reject(err);
          resolve({
            id: log.id,
            userId: log.userId,
            recipient: log.recipient,
            channel: log.channel,
            type: log.type,
            subject: log.subject,
            body: log.body,
            status: log.status,
            metadata: log.metadata,
            createdAt: now,
          });
        }
      );
    });
  }

  static async getLogs(limit = 50): Promise<NotificationLogDTO[]> {
    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM notification_logs ORDER BY created_at DESC LIMIT ?`, [limit], (err, rows: any[]) => {
        if (err) return reject(err);
        resolve((rows || []).map(r => ({
          id: r.id,
          userId: r.user_id,
          recipient: r.recipient,
          channel: r.channel as NotificationChannel,
          type: r.type as NotificationType,
          subject: r.subject,
          body: r.body,
          status: r.status as 'SENT' | 'FAILED',
          metadata: r.metadata ? JSON.parse(r.metadata) : undefined,
          createdAt: r.created_at,
        })));
      });
    });
  }

  static async getByUserId(userId: string): Promise<NotificationLogDTO[]> {
    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM notification_logs WHERE user_id = ? ORDER BY created_at DESC`, [userId], (err, rows: any[]) => {
        if (err) return reject(err);
        resolve((rows || []).map(r => ({
          id: r.id,
          userId: r.user_id,
          recipient: r.recipient,
          channel: r.channel as NotificationChannel,
          type: r.type as NotificationType,
          subject: r.subject,
          body: r.body,
          status: r.status as 'SENT' | 'FAILED',
          metadata: r.metadata ? JSON.parse(r.metadata) : undefined,
          createdAt: r.created_at,
        })));
      });
    });
  }
}
