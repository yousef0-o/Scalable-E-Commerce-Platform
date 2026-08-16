import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import notificationRoutes from './routes/notification.routes';
import { initNotificationDb } from './db';
import { setupNotificationEventSubscribers } from './events/notification.events';
import {
  createEventBus,
  createLogger,
  correlationMiddleware,
  errorHandler,
} from '@ecommerce/shared';

dotenv.config();

const SERVICE_NAME = 'notification-service';
const PORT = process.env.NOTIFICATION_SERVICE_PORT || process.env.PORT || 3006;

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
app.use('/api/notifications', notificationRoutes);

// Centralized error handler
app.use(errorHandler);

async function start() {
  try {
    await initNotificationDb();
    logger.info('Notification SQLite Database initialized successfully');

    setupNotificationEventSubscribers(eventBus);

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
