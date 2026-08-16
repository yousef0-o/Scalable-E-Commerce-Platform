import { Router } from 'express';
import {
  OrderController,
  checkoutSchema,
  updateStatusSchema,
} from '../controllers/order.controller';
import { authMiddleware, requireRole, validateBody } from '@ecommerce/shared';

const router = Router();

// All order endpoints require authentication
router.use(authMiddleware);

router.post('/checkout', validateBody(checkoutSchema), OrderController.checkout);
router.get('/', OrderController.list);
router.get('/:id', OrderController.getById);
router.post('/:id/cancel', OrderController.cancel);

// Admin-only order status transition
router.put('/:id/status', requireRole('ADMIN'), validateBody(updateStatusSchema), OrderController.updateStatus);

export default router;
