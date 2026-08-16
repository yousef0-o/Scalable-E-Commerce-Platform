import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import cartRoutes from './routes/cart.routes';
import { createCartStore } from './storage/cart.store';
import {
  createEventBus,
  createLogger,
  correlationMiddleware,
  errorHandler,
} from '@ecommerce/shared';

dotenv.config();

const SERVICE_NAME = 'cart-service';
const PORT = process.env.CART_SERVICE_PORT || process.env.PORT || 3003;

export const logger = createLogger(SERVICE_NAME);
export const eventBus = createEventBus(SERVICE_NAME);
export const cartStore = createCartStore();

const app = express();

app.use(cors());
app.use(express.json());
app.use(correlationMiddleware);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'UP',
    service: SERVICE_NAME,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// Mount Routes
app.use('/api/cart', cartRoutes);

// Centralized error handler
app.use(errorHandler);

async function start() {
  try {
    logger.info(`Cart storage initialized (Redis enabled: ${process.env.REDIS_ENABLED === 'true'})`);

    app.listen(PORT, () => {
      logger.info(`${SERVICE_NAME} running on port ${PORT}`);
    });
  } catch (err: any) {
    logger.error(`Failed to start ${SERVICE_NAME}:`, err);
    process.exit(1);
  }
}

if (require.main === module) {
  start();
}

export default app;
