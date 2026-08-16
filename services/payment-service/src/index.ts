import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import paymentRoutes from './routes/payment.routes';
import { initPaymentDb } from './db';
import {
  createEventBus,
  createLogger,
  correlationMiddleware,
  errorHandler,
} from '@ecommerce/shared';

dotenv.config();

const SERVICE_NAME = 'payment-service';
const PORT = process.env.PAYMENT_SERVICE_PORT || process.env.PORT || 3005;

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
app.use('/api/payments', paymentRoutes);

// Centralized error handler
app.use(errorHandler);

async function start() {
  try {
    await initPaymentDb();
    logger.info('Payment SQLite Database initialized successfully');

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
