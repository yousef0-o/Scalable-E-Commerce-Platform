import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { ProductRepository } from '../models/product.repository';
import { AuthenticatedRequest, ApiResponse, CategoryDTO } from '@ecommerce/shared';

export const createCategorySchema = z.object({
  name: z.string().min(1, 'Category name is required'),
  description: z.string().optional(),
});

export class CategoryController {
  static async list(req: AuthenticatedRequest, res: Response) {
    try {
      const categories = await ProductRepository.getAllCategories();
      return res.status(200).json({
        success: true,
        data: categories,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<CategoryDTO[]>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'CATEGORY_FETCH_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async getById(req: AuthenticatedRequest, res: Response) {
    try {
      const category = await ProductRepository.findCategoryById(req.params.id);
      if (!category) {
        return res.status(404).json({
          success: false,
          error: { code: 'CATEGORY_NOT_FOUND', message: 'Category not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      return res.status(200).json({
        success: true,
        data: category,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<CategoryDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'CATEGORY_FETCH_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async create(req: AuthenticatedRequest, res: Response) {
    try {
      const slug = req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const category: CategoryDTO = {
        id: uuidv4(),
        name: req.body.name,
        slug,
        description: req.body.description,
      };

      const created = await ProductRepository.createCategory(category);
      return res.status(201).json({
        success: true,
        message: 'Category created successfully',
        data: created,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<CategoryDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'CATEGORY_CREATE_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }
}
