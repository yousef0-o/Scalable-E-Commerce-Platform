import { Router } from 'express';
import {
  CartController,
  addItemSchema,
  updateQuantitySchema,
  mergeCartSchema,
} from '../controllers/cart.controller';
import { optionalAuthMiddleware, authMiddleware, validateBody } from '@ecommerce/shared';

const router = Router();

// Cart operations can be called with or without auth (falls back to session ID)
router.use(optionalAuthMiddleware);

router.get('/', CartController.getCart);
router.post('/items', validateBody(addItemSchema), CartController.addItem);
router.put('/items/:productId', validateBody(updateQuantitySchema), CartController.updateQuantity);
router.delete('/items/:productId', CartController.removeItem);
router.delete('/', CartController.clearCart);

// Merge requires auth
router.post('/merge', authMiddleware, validateBody(mergeCartSchema), CartController.mergeCart);

export default router;
