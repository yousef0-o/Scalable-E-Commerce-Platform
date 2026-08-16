import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import productRoutes from './routes/product.routes';
import categoryRoutes from './routes/category.routes';
import { initProductDb } from './db';
import { setupProductEventSubscribers } from './events/product.events';
import {
  createEventBus,
  createLogger,
  correlationMiddleware,
  errorHandler,
} from '@ecommerce/shared';

dotenv.config();

const SERVICE_NAME = 'product-service';
const PORT = process.env.PRODUCT_SERVICE_PORT || process.env.PORT || 3002;

export const logger = createLogger(SERVICE_NAME);
export const eventBus = createEventBus(SERVICE_NAME);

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
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);

// Centralized error handler
app.use(errorHandler);

async function start() {
  try {
    await initProductDb();
    logger.info('Product SQLite Database initialized successfully');

    setupProductEventSubscribers(eventBus);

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
