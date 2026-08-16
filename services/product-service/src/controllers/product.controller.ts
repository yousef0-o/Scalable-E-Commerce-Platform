import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { ProductRepository } from '../models/product.repository';
import {
  AuthenticatedRequest,
  ApiResponse,
  PaginatedResponse,
  ProductDTO,
  EventType,
} from '@ecommerce/shared';
import { eventBus } from '../index';

export const createProductSchema = z.object({
  name: z.string().min(1, 'Product name is required'),
  description: z.string().min(1, 'Description is required'),
  price: z.number().positive('Price must be greater than 0'),
  currency: z.string().optional().default('USD'),
  sku: z.string().min(1, 'SKU is required'),
  stock: z.number().int().nonnegative('Stock must be 0 or more'),
  imageUrl: z.string().url().optional(),
  categoryId: z.string().min(1, 'Category ID is required'),
  tags: z.array(z.string()).optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateProductSchema = createProductSchema.partial();

export const reserveStockSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string(),
      quantity: z.number().int().positive(),
    })
  ).min(1),
});

export class ProductController {
  static async list(req: AuthenticatedRequest, res: Response) {
    try {
      const { search, category, minPrice, maxPrice, inStock, sort, page = '1', limit = '20' } = req.query;

      const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
      const limitNum = Math.max(1, Math.min(100, parseInt(limit as string, 10) || 20));

      const { products, total } = await ProductRepository.findProducts({
        search: search as string,
        categoryId: category as string,
        minPrice: minPrice ? parseFloat(minPrice as string) : undefined,
        maxPrice: maxPrice ? parseFloat(maxPrice as string) : undefined,
        inStock: inStock === 'true',
        sort: sort as any,
        page: pageNum,
        limit: limitNum,
      });

      const response: PaginatedResponse<ProductDTO> = {
        success: true,
        data: products,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum),
        },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      };

      return res.status(200).json(response);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'PRODUCT_FETCH_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async getById(req: AuthenticatedRequest, res: Response) {
    try {
      const product = await ProductRepository.findById(req.params.id);
      if (!product) {
        return res.status(404).json({
          success: false,
          error: { code: 'PRODUCT_NOT_FOUND', message: `Product ${req.params.id} not found` },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      return res.status(200).json({
        success: true,
        data: product,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<ProductDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'PRODUCT_FETCH_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async create(req: AuthenticatedRequest, res: Response) {
    try {
      const now = new Date().toISOString();
      const slug = req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

      const product: ProductDTO = {
        id: uuidv4(),
        name: req.body.name,
        slug,
        description: req.body.description,
        price: req.body.price,
        currency: req.body.currency || 'USD',
        sku: req.body.sku,
        stock: req.body.stock,
        imageUrl: req.body.imageUrl,
        categoryId: req.body.categoryId,
        tags: req.body.tags || [],
        isActive: req.body.isActive !== undefined ? req.body.isActive : true,
        createdAt: now,
        updatedAt: now,
      };

      const created = await ProductRepository.createProduct(product);

      return res.status(201).json({
        success: true,
        message: 'Product created successfully',
        data: created,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<ProductDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'CREATE_PRODUCT_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async update(req: AuthenticatedRequest, res: Response) {
    try {
      const updated = await ProductRepository.updateProduct(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({
          success: false,
          error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      return res.status(200).json({
        success: true,
        message: 'Product updated successfully',
        data: updated,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<ProductDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'UPDATE_PRODUCT_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  // Inter-service: Reserve stock for checkout
  static async reserveStock(req: AuthenticatedRequest, res: Response) {
    try {
      const { items } = req.body;
      const result = await ProductRepository.reserveStock(items);

      if (!result.success) {
        return res.status(400).json({
          success: false,
          error: { code: 'INSUFFICIENT_STOCK', message: result.error || 'Stock reservation failed' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      await eventBus.publish(
        EventType.PRODUCT_STOCK_RESERVED,
        { items, success: true },
        { correlationId: req.correlationId }
      );

      return res.status(200).json({
        success: true,
        message: 'Stock reserved successfully',
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'STOCK_RESERVATION_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  // Inter-service: Release stock on failed order
  static async releaseStock(req: AuthenticatedRequest, res: Response) {
    try {
      const { items } = req.body;
      await ProductRepository.releaseStock(items);

      await eventBus.publish(
        EventType.PRODUCT_STOCK_RELEASED,
        { items, success: true },
        { correlationId: req.correlationId }
      );

      return res.status(200).json({
        success: true,
        message: 'Stock released successfully',
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'STOCK_RELEASE_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }
}
