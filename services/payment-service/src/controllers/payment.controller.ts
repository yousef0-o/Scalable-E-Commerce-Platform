import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { PaymentRepository } from '../models/payment.repository';
import {
  AuthenticatedRequest,
  ApiResponse,
  PaymentDTO,
  PaymentMethod,
  EventType,
  PaymentSucceededPayload,
  PaymentFailedPayload,
} from '@ecommerce/shared';
import { eventBus, logger } from '../index';

export const processPaymentSchema = z.object({
  orderId: z.string().min(1, 'Order ID is required'),
  amount: z.number().positive('Payment amount must be positive'),
  currency: z.string().optional().default('USD'),
  method: z.enum(['CREDIT_CARD', 'PAYPAL', 'STRIPE_SIMULATOR', 'APPLE_PAY']).default('CREDIT_CARD'),
  paymentDetails: z.object({
    cardNumber: z.string().optional(),
    cardExpMonth: z.number().optional(),
    cardExpYear: z.number().optional(),
    cvv: z.string().optional(),
    paypalEmail: z.string().email().optional(),
  }).optional(),
  idempotencyKey: z.string().optional(),
});

export const refundSchema = z.object({
  paymentId: z.string().min(1, 'Payment ID is required'),
  amount: z.number().positive('Refund amount must be positive'),
  reason: z.string().optional(),
});

export class PaymentController {
  static async processPayment(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const { orderId, amount, currency = 'USD', method, paymentDetails } = req.body;
      const idempotencyKey = (req.headers['idempotency-key'] as string) || req.body.idempotencyKey;

      // 1. Check Idempotency Key
      if (idempotencyKey) {
        const existingPayment = await PaymentRepository.findByIdempotencyKey(idempotencyKey);
        if (existingPayment) {
          logger.info(`Idempotent payment match found for key: ${idempotencyKey}`);
          return res.status(200).json({
            success: true,
            message: 'Payment processed (Idempotent response)',
            data: existingPayment,
            correlationId: req.correlationId,
            timestamp: new Date().toISOString(),
          } as ApiResponse<PaymentDTO>);
        }
      }

      // 2. Gateway Simulation
      const paymentId = uuidv4();
      const cardNumber = paymentDetails?.cardNumber || '';
      const isDeclineSimulation = cardNumber.endsWith('0002');

      if (isDeclineSimulation) {
        const failedPayment = await PaymentRepository.createPayment({
          id: paymentId,
          orderId,
          userId,
          amount,
          currency,
          method: method as PaymentMethod,
          status: 'FAILED',
          transactionId: `tx_failed_${uuidv4().substring(0, 8)}`,
          idempotencyKey,
          errorMessage: 'Card was declined by issuing bank (Simulation)',
        });

        await eventBus.publish<PaymentFailedPayload>(
          EventType.PAYMENT_FAILED,
          {
            orderId,
            userId,
            amount,
            reason: 'Card was declined (Simulation)',
          },
          { correlationId: req.correlationId }
        );

        return res.status(402).json({
          success: false,
          error: { code: 'PAYMENT_DECLINED', message: 'Payment was declined by issuing bank' },
          data: failedPayment,
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse<PaymentDTO>);
      }

      // Successful Payment Simulation
      const transactionId = `tx_${method.toLowerCase()}_${uuidv4().replace(/-/g, '').substring(0, 16)}`;
      const payment = await PaymentRepository.createPayment({
        id: paymentId,
        orderId,
        userId,
        amount,
        currency,
        method: method as PaymentMethod,
        status: 'SUCCEEDED',
        transactionId,
        idempotencyKey,
      });

      // Publish Payment Succeeded Event
      await eventBus.publish<PaymentSucceededPayload>(
        EventType.PAYMENT_SUCCEEDED,
        {
          payment,
          orderId,
          userId,
          amount,
        },
        { correlationId: req.correlationId }
      );

      logger.info(`Payment ${payment.id} succeeded for order ${orderId} ($${payment.amount})`);

      return res.status(200).json({
        success: true,
        message: 'Payment processed successfully',
        data: payment,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<PaymentDTO>);
    } catch (err: any) {
      logger.error('Payment processing error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'PAYMENT_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async getById(req: AuthenticatedRequest, res: Response) {
    try {
      const payment = await PaymentRepository.findById(req.params.id);
      if (!payment) {
        return res.status(404).json({
          success: false,
          error: { code: 'PAYMENT_NOT_FOUND', message: 'Payment not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      return res.status(200).json({
        success: true,
        data: payment,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<PaymentDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'PAYMENT_FETCH_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async getByOrderId(req: AuthenticatedRequest, res: Response) {
    try {
      const payment = await PaymentRepository.findByOrderId(req.params.orderId);
      if (!payment) {
        return res.status(404).json({
          success: false,
          error: { code: 'PAYMENT_NOT_FOUND', message: 'No payment found for this order' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      return res.status(200).json({
        success: true,
        data: payment,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<PaymentDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'PAYMENT_FETCH_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async refund(req: AuthenticatedRequest, res: Response) {
    try {
      const { paymentId, amount, reason } = req.body;
      const existing = await PaymentRepository.findById(paymentId);

      if (!existing) {
        return res.status(404).json({
          success: false,
          error: { code: 'PAYMENT_NOT_FOUND', message: 'Payment not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      if (existing.status !== 'SUCCEEDED') {
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_STATUS', message: 'Only successful payments can be refunded' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      const refundId = uuidv4();
      await PaymentRepository.recordRefund({
        id: refundId,
        paymentId,
        amount,
        reason,
      });

      await eventBus.publish(
        EventType.PAYMENT_REFUNDED,
        { paymentId, orderId: existing.orderId, amount, reason },
        { correlationId: req.correlationId }
      );

      return res.status(200).json({
        success: true,
        message: 'Refund processed successfully',
        data: { refundId, paymentId, amount, status: 'REFUNDED' },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'REFUND_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }
}
