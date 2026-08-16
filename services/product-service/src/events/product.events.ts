import { EventType, DomainEvent, OrderStatusChangedPayload, PaymentFailedPayload, IEventBus } from '@ecommerce/shared';
import { ProductRepository } from '../models/product.repository';
import { logger } from '../index';

export function setupProductEventSubscribers(eventBus: IEventBus) {
  // Listen for order cancellation
  eventBus.subscribe(EventType.ORDER_CANCELLED, async (event: DomainEvent<OrderStatusChangedPayload>) => {
    try {
      const order = event.payload.order;
      if (order && order.items && order.items.length > 0) {
        logger.info(`Restoring stock for cancelled order ${order.id}`);
        const items = order.items.map(item => ({
          productId: item.productId,
          quantity: item.quantity,
        }));
        await ProductRepository.releaseStock(items);
      }
    } catch (err: any) {
      logger.error(`Error processing ORDER_CANCELLED event:`, err);
    }
  });

  logger.info('Product event subscribers registered');
}
