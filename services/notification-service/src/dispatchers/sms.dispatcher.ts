import { logger } from '../index';

export interface SMSPayload {
  to: string;
  message: string;
}

class SMSDispatcher {
  async send(payload: SMSPayload): Promise<boolean> {
    // Structured SMS simulation / Twilio pluggable adapter
    logger.info(`📱 [SMS DISPATCH] TO: ${payload.to} | MESSAGE: ${payload.message}`);
    return true;
  }
}

export const smsDispatcher = new SMSDispatcher();
