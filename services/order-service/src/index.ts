import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import orderRoutes from './routes/order.routes';
import { initOrderDb } from './db';
import { setupOrderEventSubscribers } from './events/order.events';
import {
  createEventBus,
  createLogger,
  correlationMiddleware,
  errorHandler,
} from '@ecommerce/shared';

dotenv.config();

const SERVICE_NAME = 'order-service';
const PORT = process.env.ORDER_SERVICE_PORT || process.env.PORT || 3004;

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
app.use('/api/orders', orderRoutes);

// Centralized error handler
app.use(errorHandler);

async function start() {
  try {
    await initOrderDb();
    logger.info('Order SQLite Database initialized successfully');

    setupOrderEventSubscribers(eventBus);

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
