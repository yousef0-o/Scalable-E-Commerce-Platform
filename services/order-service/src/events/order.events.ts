import {
  EventType,
  DomainEvent,
  PaymentSucceededPayload,
  PaymentFailedPayload,
  IEventBus,
} from '@ecommerce/shared';
import { OrderRepository } from '../models/order.repository';
import { logger } from '../index';

export function setupOrderEventSubscribers(eventBus: IEventBus) {
  // Listen for successful payment -> update order to PAID
  eventBus.subscribe(EventType.PAYMENT_SUCCEEDED, async (event: DomainEvent<PaymentSucceededPayload>) => {
    try {
      const { orderId, payment } = event.payload;
      logger.info(`Processing PAYMENT_SUCCEEDED for order ${orderId} (Payment ID: ${payment.id})`);

      const updated = await OrderRepository.updateStatus(orderId, 'PAID', {
        paymentId: payment.id,
        notes: `Payment completed via ${payment.method} ($${payment.amount})`,
      });

      if (updated) {
        logger.info(`Order ${orderId} successfully transitioned to PAID`);
        await eventBus.publish(EventType.ORDER_PAID, { order: updated }, { correlationId: event.correlationId });
      }
    } catch (err: any) {
      logger.error('Error processing PAYMENT_SUCCEEDED in order-service:', err);
    }
  });

  // Listen for failed payment -> update order to PAYMENT_PENDING or CANCELLED
  eventBus.subscribe(EventType.PAYMENT_FAILED, async (event: DomainEvent<PaymentFailedPayload>) => {
    try {
      const { orderId, reason } = event.payload;
      logger.warn(`Processing PAYMENT_FAILED for order ${orderId}: ${reason}`);

      await OrderRepository.updateStatus(orderId, 'PAYMENT_PENDING', {
        notes: `Payment failed: ${reason}`,
      });
    } catch (err: any) {
      logger.error('Error processing PAYMENT_FAILED in order-service:', err);
    }
  });

  logger.info('Order event subscribers registered');
}
