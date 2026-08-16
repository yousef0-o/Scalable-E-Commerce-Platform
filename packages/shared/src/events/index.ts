import { OrderDTO, PaymentDTO, UserDTO, StockReservationItem } from '../types';

export enum EventType {
  USER_REGISTERED = 'user.registered',
  USER_UPDATED = 'user.updated',
  
  PRODUCT_STOCK_RESERVED = 'product.stock.reserved',
  PRODUCT_STOCK_RELEASED = 'product.stock.released',
  PRODUCT_STOCK_DEDUCTED = 'product.stock.deducted',
  PRODUCT_STOCK_LOW = 'product.stock.low',
  
  CART_UPDATED = 'cart.updated',
  CART_CLEARED = 'cart.cleared',
  
  ORDER_CREATED = 'order.created',
  ORDER_PAID = 'order.paid',
  ORDER_SHIPPED = 'order.shipped',
  ORDER_CANCELLED = 'order.cancelled',
  ORDER_DELIVERED = 'order.delivered',
  
  PAYMENT_PENDING = 'payment.pending',
  PAYMENT_SUCCEEDED = 'payment.succeeded',
  PAYMENT_FAILED = 'payment.failed',
  PAYMENT_REFUNDED = 'payment.refunded',
  
  NOTIFICATION_SENT = 'notification.sent',
}

export interface DomainEvent<T = unknown> {
  eventId: string;
  eventType: EventType;
  timestamp: string;
  correlationId?: string;
  sourceService: string;
  payload: T;
}

// Concrete Payloads
export interface UserRegisteredPayload {
  user: UserDTO;
}

export interface OrderCreatedPayload {
  order: OrderDTO;
  items: StockReservationItem[];
}

export interface OrderStatusChangedPayload {
  orderId: string;
  userId: string;
  oldStatus: string;
  newStatus: string;
  order: OrderDTO;
}

export interface PaymentSucceededPayload {
  payment: PaymentDTO;
  orderId: string;
  userId: string;
  amount: number;
}

export interface PaymentFailedPayload {
  orderId: string;
  userId: string;
  amount: number;
  reason: string;
}

export interface StockReservationPayload {
  orderId: string;
  items: StockReservationItem[];
  success: boolean;
}
