import Redis from 'ioredis';
import { CartDTO, CartItemDTO } from '@ecommerce/shared';
import { logger } from '../index';

export interface ICartStore {
  getCart(key: string): Promise<CartDTO | null>;
  saveCart(key: string, cart: CartDTO, ttlSeconds?: number): Promise<void>;
  deleteCart(key: string): Promise<void>;
}

export class MemoryCartStore implements ICartStore {
  private store = new Map<string, { cart: CartDTO; expiresAt: number }>();
  private defaultTTL = 7 * 24 * 3600 * 1000; // 7 days

  async getCart(key: string): Promise<CartDTO | null> {
    const item = this.store.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return item.cart;
  }

  async saveCart(key: string, cart: CartDTO, ttlSeconds = 7 * 24 * 3600): Promise<void> {
    this.store.set(key, {
      cart,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async deleteCart(key: string): Promise<void> {
    this.store.delete(key);
  }
}

export class RedisCartStore implements ICartStore {
  private client: Redis;
  private defaultTTL = 7 * 24 * 3600; // 7 days in seconds

  constructor(host = 'localhost', port = 6379) {
    this.client = new Redis({
      host,
      port,
      retryStrategy: (times) => Math.min(times * 100, 3000),
      maxRetriesPerRequest: 1,
    });

    this.client.on('error', (err) => {
      logger.warn(`[RedisCartStore] Redis error: ${err.message}`);
    });
  }

  async getCart(key: string): Promise<CartDTO | null> {
    try {
      const data = await this.client.get(`cart:${key}`);
      if (!data) return null;
      return JSON.parse(data) as CartDTO;
    } catch {
      return null;
    }
  }

  async saveCart(key: string, cart: CartDTO, ttlSeconds = this.defaultTTL): Promise<void> {
    try {
      await this.client.setex(`cart:${key}`, ttlSeconds, JSON.stringify(cart));
    } catch (err: any) {
      logger.warn(`[RedisCartStore] Failed to save cart to Redis: ${err.message}`);
    }
  }

  async deleteCart(key: string): Promise<void> {
    try {
      await this.client.del(`cart:${key}`);
    } catch {
      // Ignore cleanup error
    }
  }
}

export function createCartStore(): ICartStore {
  const isRedisEnabled = process.env.REDIS_ENABLED === 'true';
  const redisHost = process.env.REDIS_HOST || 'localhost';
  const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);

  if (isRedisEnabled) {
    return new RedisCartStore(redisHost, redisPort);
  }
  return new MemoryCartStore();
}
