import { v4 as uuidv4 } from 'uuid';
import {
  EventType,
  DomainEvent,
  UserRegisteredPayload,
  OrderCreatedPayload,
  PaymentSucceededPayload,
  OrderStatusChangedPayload,
  IEventBus,
} from '@ecommerce/shared';
import { NotificationRepository } from '../models/notification.repository';
import { emailDispatcher } from '../dispatchers/email.dispatcher';
import { smsDispatcher } from '../dispatchers/sms.dispatcher';
import { logger } from '../index';

export function setupNotificationEventSubscribers(eventBus: IEventBus) {
  // 1. User Registered
  eventBus.subscribe(EventType.USER_REGISTERED, async (event: DomainEvent<UserRegisteredPayload>) => {
    try {
      const user = event.payload.user;
      const subject = `Welcome to E-Commerce Platform, ${user.firstName}!`;
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #2563eb;">Welcome aboard, ${user.firstName}!</h2>
          <p>Thank you for creating an account on our scalable microservices e-commerce platform.</p>
          <p>You can now browse products, add items to your cart, and place orders smoothly.</p>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;">
          <p style="font-size: 12px; color: #64748b;">Account Email: ${user.email}</p>
        </div>
      `;

      await emailDispatcher.send({ to: user.email, subject, html });

      await NotificationRepository.logNotification({
        id: uuidv4(),
        userId: user.id,
        recipient: user.email,
        channel: 'EMAIL',
        type: 'USER_WELCOME',
        subject,
        body: `Welcome email sent to ${user.email}`,
        status: 'SENT',
      });
    } catch (err: any) {
      logger.error('Error handling USER_REGISTERED event:', err);
    }
  });

  // 2. Order Created
  eventBus.subscribe(EventType.ORDER_CREATED, async (event: DomainEvent<OrderCreatedPayload>) => {
    try {
      const order = event.payload.order;
      const subject = `Order Confirmed: #${order.id.substring(0, 8)}`;
      const itemsList = order.items
        .map(i => `<li>${i.productName} (x${i.quantity}) - $${i.subtotal}</li>`)
        .join('');

      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #16a34a;">Thank you for your order!</h2>
          <p>Your order <strong>#${order.id}</strong> has been received and is being processed.</p>
          <h3>Order Summary:</h3>
          <ul>${itemsList}</ul>
          <p><strong>Total: $${order.totalAmount} ${order.currency}</strong></p>
          <p><strong>Shipping to:</strong> ${order.shippingAddress.street}, ${order.shippingAddress.city}, ${order.shippingAddress.country}</p>
        </div>
      `;

      await emailDispatcher.send({ to: `user_${order.userId}@ecommerce.local`, subject, html });

      await NotificationRepository.logNotification({
        id: uuidv4(),
        userId: order.userId,
        recipient: `user_${order.userId}@ecommerce.local`,
        channel: 'EMAIL',
        type: 'ORDER_CONFIRMATION',
        subject,
        body: `Order confirmation for order ${order.id} ($${order.totalAmount})`,
        status: 'SENT',
        metadata: { orderId: order.id, totalAmount: order.totalAmount },
      });
    } catch (err: any) {
      logger.error('Error handling ORDER_CREATED event:', err);
    }
  });

  // 3. Payment Succeeded
  eventBus.subscribe(EventType.PAYMENT_SUCCEEDED, async (event: DomainEvent<PaymentSucceededPayload>) => {
    try {
      const { payment, orderId, userId, amount } = event.payload;
      const subject = `Payment Receipt for Order #${orderId.substring(0, 8)}`;
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #2563eb;">Payment Successful</h2>
          <p>We received your payment of <strong>$${amount} ${payment.currency}</strong> for Order <strong>#${orderId}</strong>.</p>
          <p><strong>Transaction ID:</strong> ${payment.transactionId}</p>
          <p><strong>Payment Method:</strong> ${payment.method}</p>
        </div>
      `;

      await emailDispatcher.send({ to: `user_${userId}@ecommerce.local`, subject, html });

      await NotificationRepository.logNotification({
        id: uuidv4(),
        userId,
        recipient: `user_${userId}@ecommerce.local`,
        channel: 'EMAIL',
        type: 'PAYMENT_RECEIPT',
        subject,
        body: `Payment receipt of $${amount} for order ${orderId}`,
        status: 'SENT',
        metadata: { paymentId: payment.id, transactionId: payment.transactionId },
      });
    } catch (err: any) {
      logger.error('Error handling PAYMENT_SUCCEEDED event:', err);
    }
  });

  // 4. Order Shipped
  eventBus.subscribe(EventType.ORDER_SHIPPED, async (event: DomainEvent<{ order: any; trackingNumber?: string }>) => {
    try {
      const { order, trackingNumber } = event.payload;
      const subject = `Your Order #${order.id.substring(0, 8)} Has Shipped!`;
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #0284c7;">Your package is on the way!</h2>
          <p>Order <strong>#${order.id}</strong> has shipped.</p>
          ${trackingNumber ? `<p><strong>Tracking Number:</strong> ${trackingNumber}</p>` : ''}
        </div>
      `;

      await emailDispatcher.send({ to: `user_${order.userId}@ecommerce.local`, subject, html });
      await smsDispatcher.send({ to: '+1234567890', message: `Your order #${order.id.substring(0, 8)} has shipped! Tracking: ${trackingNumber || 'N/A'}` });

      await NotificationRepository.logNotification({
        id: uuidv4(),
        userId: order.userId,
        recipient: `user_${order.userId}@ecommerce.local`,
        channel: 'EMAIL',
        type: 'ORDER_SHIPPED',
        subject,
        body: `Order ${order.id} shipped with tracking ${trackingNumber || 'N/A'}`,
        status: 'SENT',
      });
    } catch (err: any) {
      logger.error('Error handling ORDER_SHIPPED event:', err);
    }
  });

  logger.info('Notification event subscribers registered');
}
