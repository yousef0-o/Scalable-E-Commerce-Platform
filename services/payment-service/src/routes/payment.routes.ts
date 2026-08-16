import { Router } from 'express';
import {
  PaymentController,
  processPaymentSchema,
  refundSchema,
} from '../controllers/payment.controller';
import { authMiddleware, requireRole, validateBody } from '@ecommerce/shared';

const router = Router();

router.use(authMiddleware);

router.post('/process', validateBody(processPaymentSchema), PaymentController.processPayment);
router.get('/:id', PaymentController.getById);
router.get('/order/:orderId', PaymentController.getByOrderId);

// Admin-only refund
router.post('/refund', requireRole('ADMIN'), validateBody(refundSchema), PaymentController.refund);

export default router;
