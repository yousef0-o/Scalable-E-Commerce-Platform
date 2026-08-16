import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { OrderRepository } from '../models/order.repository';
import {
  AuthenticatedRequest,
  ApiResponse,
  OrderDTO,
  OrderStatus,
  EventType,
  OrderCreatedPayload,
} from '@ecommerce/shared';
import { eventBus, logger } from '../index';

export const checkoutSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string().min(1),
      productName: z.string().min(1),
      price: z.number().positive(),
      quantity: z.number().int().positive(),
    })
  ).min(1, 'Order must contain at least one item'),
  shippingAddress: z.object({
    street: z.string().min(1, 'Street is required'),
    city: z.string().min(1, 'City is required'),
    state: z.string().min(1, 'State is required'),
    postalCode: z.string().min(1, 'Postal code is required'),
    country: z.string().min(1, 'Country is required'),
  }),
  currency: z.string().optional().default('USD'),
  notes: z.string().optional(),
});

export const updateStatusSchema = z.object({
  status: z.enum([
    'PENDING',
    'PAYMENT_PENDING',
    'PAID',
    'PROCESSING',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
    'REFUNDED',
  ]),
  trackingNumber: z.string().optional(),
  notes: z.string().optional(),
});

export class OrderController {
  static async checkout(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const { items, shippingAddress, currency = 'USD', notes } = req.body;

      // Calculate total
      let totalAmount = 0;
      for (const item of items) {
        totalAmount += item.price * item.quantity;
      }
      totalAmount = Number(totalAmount.toFixed(2));

      const orderId = uuidv4();

      // Create Order in DB
      const order = await OrderRepository.createOrder({
        id: orderId,
        userId,
        status: 'PENDING',
        items,
        totalAmount,
        currency,
        shippingAddress,
        notes,
      });

      // Publish OrderCreated Domain Event
      await eventBus.publish<OrderCreatedPayload>(
        EventType.ORDER_CREATED,
        {
          order,
          items: items.map((i: any) => ({ productId: i.productId, quantity: i.quantity })),
        },
        { correlationId: req.correlationId }
      );

      logger.info(`Order ${order.id} placed successfully by user ${userId} for $${order.totalAmount}`);

      return res.status(201).json({
        success: true,
        message: 'Order created successfully',
        data: order,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<OrderDTO>);
    } catch (err: any) {
      logger.error('Checkout error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'CHECKOUT_FAILED', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async list(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const isAdmin = req.user!.role === 'ADMIN';

      const orders = await OrderRepository.findByUserId(isAdmin ? undefined : userId);

      return res.status(200).json({
        success: true,
        data: orders,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<OrderDTO[]>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'FETCH_ORDERS_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async getById(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const isAdmin = req.user!.role === 'ADMIN';
      const order = await OrderRepository.findById(req.params.id);

      if (!order) {
        return res.status(404).json({
          success: false,
          error: { code: 'ORDER_NOT_FOUND', message: `Order ${req.params.id} not found` },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      if (!isAdmin && order.userId !== userId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'You do not have access to this order' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      return res.status(200).json({
        success: true,
        data: order,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<OrderDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'FETCH_ORDER_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async updateStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const { status, trackingNumber, notes } = req.body;
      const orderId = req.params.id;

      const updated = await OrderRepository.updateStatus(orderId, status as OrderStatus, {
        trackingNumber,
        notes,
      });

      if (!updated) {
        return res.status(404).json({
          success: false,
          error: { code: 'ORDER_NOT_FOUND', message: 'Order not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      if (status === 'SHIPPED') {
        await eventBus.publish(
          EventType.ORDER_SHIPPED,
          { order: updated, trackingNumber },
          { correlationId: req.correlationId }
        );
      } else if (status === 'DELIVERED') {
        await eventBus.publish(
          EventType.ORDER_DELIVERED,
          { order: updated },
          { correlationId: req.correlationId }
        );
      }

      return res.status(200).json({
        success: true,
        message: `Order status updated to ${status}`,
        data: updated,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<OrderDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'UPDATE_STATUS_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async cancel(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const isAdmin = req.user!.role === 'ADMIN';
      const order = await OrderRepository.findById(req.params.id);

      if (!order) {
        return res.status(404).json({
          success: false,
          error: { code: 'ORDER_NOT_FOUND', message: 'Order not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      if (!isAdmin && order.userId !== userId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'You do not have access to cancel this order' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      if (['SHIPPED', 'DELIVERED', 'CANCELLED'].includes(order.status)) {
        return res.status(400).json({
          success: false,
          error: { code: 'CANNOT_CANCEL', message: `Order cannot be cancelled in state '${order.status}'` },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      const updated = await OrderRepository.updateStatus(order.id, 'CANCELLED', { notes: 'Cancelled by user' });

      await eventBus.publish(
        EventType.ORDER_CANCELLED,
        { orderId: order.id, userId: order.userId, oldStatus: order.status, newStatus: 'CANCELLED', order: updated! },
        { correlationId: req.correlationId }
      );

      return res.status(200).json({
        success: true,
        message: 'Order cancelled successfully',
        data: updated,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<OrderDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'CANCEL_ORDER_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }
}
