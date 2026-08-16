import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { cartStore } from '../index';
import {
  AuthenticatedRequest,
  ApiResponse,
  CartDTO,
  CartItemDTO,
  EventType,
} from '@ecommerce/shared';
import { eventBus } from '../index';

export const addItemSchema = z.object({
  productId: z.string().min(1, 'Product ID is required'),
  name: z.string().min(1, 'Product name is required'),
  price: z.number().positive('Price must be positive'),
  quantity: z.number().int().positive('Quantity must be at least 1').default(1),
  imageUrl: z.string().optional(),
  sku: z.string().optional(),
});

export const updateQuantitySchema = z.object({
  quantity: z.number().int().min(0, 'Quantity cannot be negative'),
});

export const mergeCartSchema = z.object({
  sessionId: z.string().min(1, 'Session ID is required'),
});

function getCartIdentifier(req: AuthenticatedRequest): { key: string; userId?: string; sessionId?: string } {
  if (req.user && req.user.userId) {
    return { key: `user:${req.user.userId}`, userId: req.user.userId };
  }
  const sessionId = (req.headers['x-session-id'] as string) || (req.query.sessionId as string) || 'anonymous';
  return { key: `session:${sessionId}`, sessionId };
}

function calculateTotals(items: CartItemDTO[]): { totalItems: number; totalAmount: number } {
  let totalItems = 0;
  let totalAmount = 0;
  for (const item of items) {
    item.subtotal = Number((item.price * item.quantity).toFixed(2));
    totalItems += item.quantity;
    totalAmount += item.subtotal;
  }
  return {
    totalItems,
    totalAmount: Number(totalAmount.toFixed(2)),
  };
}

export class CartController {
  static async getCart(req: AuthenticatedRequest, res: Response) {
    try {
      const { key, userId, sessionId } = getCartIdentifier(req);
      let cart = await cartStore.getCart(key);

      if (!cart) {
        cart = {
          id: uuidv4(),
          userId,
          sessionId,
          items: [],
          totalItems: 0,
          totalAmount: 0,
          updatedAt: new Date().toISOString(),
        };
      }

      return res.status(200).json({
        success: true,
        data: cart,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<CartDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'GET_CART_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async addItem(req: AuthenticatedRequest, res: Response) {
    try {
      const { key, userId, sessionId } = getCartIdentifier(req);
      const { productId, name, price, quantity, imageUrl, sku } = req.body;

      let cart = await cartStore.getCart(key);
      if (!cart) {
        cart = {
          id: uuidv4(),
          userId,
          sessionId,
          items: [],
          totalItems: 0,
          totalAmount: 0,
          updatedAt: new Date().toISOString(),
        };
      }

      const existingIndex = cart.items.findIndex(i => i.productId === productId);
      if (existingIndex > -1) {
        cart.items[existingIndex].quantity += quantity;
        cart.items[existingIndex].subtotal = Number((cart.items[existingIndex].price * cart.items[existingIndex].quantity).toFixed(2));
      } else {
        const newItem: CartItemDTO = {
          productId,
          name,
          price,
          quantity,
          imageUrl,
          sku,
          subtotal: Number((price * quantity).toFixed(2)),
        };
        cart.items.push(newItem);
      }

      const totals = calculateTotals(cart.items);
      cart.totalItems = totals.totalItems;
      cart.totalAmount = totals.totalAmount;
      cart.updatedAt = new Date().toISOString();

      await cartStore.saveCart(key, cart);

      await eventBus.publish(
        EventType.CART_UPDATED,
        { cartId: cart.id, userId, totalItems: cart.totalItems },
        { correlationId: req.correlationId }
      );

      return res.status(200).json({
        success: true,
        message: 'Item added to cart',
        data: cart,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<CartDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'ADD_ITEM_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async updateQuantity(req: AuthenticatedRequest, res: Response) {
    try {
      const { key, userId } = getCartIdentifier(req);
      const { productId } = req.params;
      const { quantity } = req.body;

      const cart = await cartStore.getCart(key);
      if (!cart) {
        return res.status(404).json({
          success: false,
          error: { code: 'CART_NOT_FOUND', message: 'Cart is empty or does not exist' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      if (quantity === 0) {
        cart.items = cart.items.filter(i => i.productId !== productId);
      } else {
        const item = cart.items.find(i => i.productId === productId);
        if (!item) {
          return res.status(404).json({
            success: false,
            error: { code: 'ITEM_NOT_FOUND', message: 'Product not found in cart' },
            correlationId: req.correlationId,
            timestamp: new Date().toISOString(),
          } as ApiResponse);
        }
        item.quantity = quantity;
        item.subtotal = Number((item.price * quantity).toFixed(2));
      }

      const totals = calculateTotals(cart.items);
      cart.totalItems = totals.totalItems;
      cart.totalAmount = totals.totalAmount;
      cart.updatedAt = new Date().toISOString();

      await cartStore.saveCart(key, cart);

      return res.status(200).json({
        success: true,
        message: 'Cart updated',
        data: cart,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<CartDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'UPDATE_QUANTITY_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async removeItem(req: AuthenticatedRequest, res: Response) {
    try {
      const { key } = getCartIdentifier(req);
      const { productId } = req.params;

      const cart = await cartStore.getCart(key);
      if (!cart) {
        return res.status(404).json({
          success: false,
          error: { code: 'CART_NOT_FOUND', message: 'Cart not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      cart.items = cart.items.filter(i => i.productId !== productId);
      const totals = calculateTotals(cart.items);
      cart.totalItems = totals.totalItems;
      cart.totalAmount = totals.totalAmount;
      cart.updatedAt = new Date().toISOString();

      await cartStore.saveCart(key, cart);

      return res.status(200).json({
        success: true,
        message: 'Item removed from cart',
        data: cart,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<CartDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'REMOVE_ITEM_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async clearCart(req: AuthenticatedRequest, res: Response) {
    try {
      const { key } = getCartIdentifier(req);
      await cartStore.deleteCart(key);

      return res.status(200).json({
        success: true,
        message: 'Cart cleared successfully',
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'CLEAR_CART_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  // Merge Guest Cart into Logged-in User Cart
  static async mergeCart(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.userId;
      if (!userId) {
        return res.status(401).json({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'User must be authenticated to merge carts' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      const { sessionId } = req.body;
      const guestKey = `session:${sessionId}`;
      const userKey = `user:${userId}`;

      const guestCart = await cartStore.getCart(guestKey);
      let userCart = await cartStore.getCart(userKey);

      if (!userCart) {
        userCart = {
          id: uuidv4(),
          userId,
          items: [],
          totalItems: 0,
          totalAmount: 0,
          updatedAt: new Date().toISOString(),
        };
      }

      if (guestCart && guestCart.items.length > 0) {
        for (const gItem of guestCart.items) {
          const existing = userCart.items.find(i => i.productId === gItem.productId);
          if (existing) {
            existing.quantity += gItem.quantity;
          } else {
            userCart.items.push(gItem);
          }
        }

        const totals = calculateTotals(userCart.items);
        userCart.totalItems = totals.totalItems;
        userCart.totalAmount = totals.totalAmount;
        userCart.updatedAt = new Date().toISOString();

        await cartStore.saveCart(userKey, userCart);
        await cartStore.deleteCart(guestKey);
      }

      return res.status(200).json({
        success: true,
        message: 'Carts merged successfully',
        data: userCart,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<CartDTO>);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'MERGE_CART_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }
}
