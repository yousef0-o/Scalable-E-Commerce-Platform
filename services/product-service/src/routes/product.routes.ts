import { Router } from 'express';
import {
  ProductController,
  createProductSchema,
  updateProductSchema,
  reserveStockSchema,
} from '../controllers/product.controller';
import { authMiddleware, requireRole, validateBody } from '@ecommerce/shared';

const router = Router();

// Public Catalog Queries
router.get('/', ProductController.list);
router.get('/:id', ProductController.getById);

// Admin-only Product CRUD
router.post('/', authMiddleware, requireRole('ADMIN'), validateBody(createProductSchema), ProductController.create);
router.put('/:id', authMiddleware, requireRole('ADMIN'), validateBody(updateProductSchema), ProductController.update);

// Internal Inter-Service Stock Management Endpoints
router.post('/reserve-stock', validateBody(reserveStockSchema), ProductController.reserveStock);
router.post('/release-stock', validateBody(reserveStockSchema), ProductController.releaseStock);

export default router;
