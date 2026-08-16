import { Router } from 'express';
import { CategoryController, createCategorySchema } from '../controllers/category.controller';
import { authMiddleware, requireRole, validateBody } from '@ecommerce/shared';

const router = Router();

router.get('/', CategoryController.list);
router.get('/:id', CategoryController.getById);
router.post('/', authMiddleware, requireRole('ADMIN'), validateBody(createCategorySchema), CategoryController.create);

export default router;
