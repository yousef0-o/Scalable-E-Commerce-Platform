import nodemailer from 'nodemailer';
import { logger } from '../index';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

class EmailDispatcher {
  private transporter: nodemailer.Transporter | null = null;
  private fromEmail: string;

  constructor() {
    this.fromEmail = process.env.NOTIFICATION_EMAIL_FROM || 'no-reply@ecommerce-platform.local';
    const host = process.env.SMTP_HOST || 'localhost';
    const port = parseInt(process.env.SMTP_PORT || '1025', 10);

    try {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        ignoreTLS: true,
      });
    } catch (err: any) {
      logger.warn(`Could not initialize SMTP transport: ${err.message}. Using console logger.`);
    }
  }

  async send(payload: EmailPayload): Promise<boolean> {
    try {
      if (this.transporter) {
        await this.transporter.sendMail({
          from: this.fromEmail,
          to: payload.to,
          subject: payload.subject,
          html: payload.html,
          text: payload.text || payload.subject,
        });
        logger.info(`[EmailDispatcher] Sent email "${payload.subject}" to ${payload.to}`);
        return true;
      }
    } catch (err: any) {
      logger.warn(`[EmailDispatcher] SMTP send failed: ${err.message}. Logged email to console.`);
    }

    // Console fallback
    logger.info(`📧 [MOCK EMAIL] TO: ${payload.to} | SUBJECT: ${payload.subject}`);
    return true;
  }
}

export const emailDispatcher = new EmailDispatcher();
