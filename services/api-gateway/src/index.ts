import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { createProxyMiddleware, fixRequestBody } from 'http-proxy-middleware';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import jwt from 'jsonwebtoken';
import {
  createLogger,
  correlationMiddleware,
  JWT_SECRET,
  AuthenticatedUserPayload,
} from '@ecommerce/shared';
import { swaggerDocument } from './swagger';

dotenv.config();

const SERVICE_NAME = 'api-gateway';
const PORT = process.env.GATEWAY_PORT || process.env.PORT || 8000;
export const logger = createLogger(SERVICE_NAME);

const app = express();

// Security & Middlewares
app.use(helmet({ contentSecurityPolicy: false })); // allow swagger & dashboard inline scripts
app.use(cors());
app.use(correlationMiddleware);

// Global Rate Limiting: 200 requests per minute
const limiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 200,
  message: {
    success: false,
    error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests, please try again later.' },
  },
});
app.use('/api', limiter);

// Downstream Service Targets
const services = {
  user: process.env.USER_SERVICE_URL || 'http://localhost:3001',
  product: process.env.PRODUCT_SERVICE_URL || 'http://localhost:3002',
  cart: process.env.CART_SERVICE_URL || 'http://localhost:3003',
  order: process.env.ORDER_SERVICE_URL || 'http://localhost:3004',
  payment: process.env.PAYMENT_SERVICE_URL || 'http://localhost:3005',
  notification: process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3006',
};

// Centralized JWT Auth Interceptor & Header Forwarding
function authForwardingMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as AuthenticatedUserPayload;
      req.headers['x-user-id'] = decoded.userId;
      req.headers['x-user-email'] = decoded.email;
      req.headers['x-user-role'] = decoded.role;
    } catch {
      // Allow downstream service to handle token validity or let optional auth pass
    }
  }
  next();
}

app.use(authForwardingMiddleware);

// Swagger Documentation
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Interactive Dashboard UI
app.get(['/', '/dashboard'], (req, res) => {
  const distPath = path.join(__dirname, 'dashboard.html');
  const srcPath = path.join(__dirname, '../src/dashboard.html');
  const fileToServe = fs.existsSync(distPath) ? distPath : srcPath;
  res.sendFile(fileToServe);
});

// Aggregated Health Check
app.get('/health', async (req, res) => {
  const serviceEntries = Object.entries(services);
  const healthResults: Record<string, any> = {};
  let overallHealthy = true;

  await Promise.all(
    serviceEntries.map(async ([name, url]) => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 2000);
        const resp = await fetch(`${url}/health`, { signal: controller.signal });
        clearTimeout(timeout);
        const data = await resp.json();
        healthResults[name] = { status: 'UP', url, data };
      } catch (err: any) {
        overallHealthy = false;
        healthResults[name] = { status: 'DOWN', url, error: err.message };
      }
    })
  );

  const statusCode = overallHealthy ? 200 : 503;
  res.status(statusCode).json({
    status: overallHealthy ? 'UP' : 'DEGRADED',
    gateway: { service: SERVICE_NAME, uptime: process.uptime() },
    services: healthResults,
    timestamp: new Date().toISOString(),
  });
});

// Proxy helper with error logging & correlation ID injection
function makeProxy(targetUrl: string) {
  return createProxyMiddleware({
    target: targetUrl,
    changeOrigin: true,
    on: {
      proxyReq: (proxyReq, req: any) => {
        fixRequestBody(proxyReq, req);
        if (req.correlationId) {
          proxyReq.setHeader('x-correlation-id', req.correlationId);
        }
        if (req.headers['x-user-id']) {
          proxyReq.setHeader('x-user-id', req.headers['x-user-id']);
        }
        if (req.headers['x-user-email']) {
          proxyReq.setHeader('x-user-email', req.headers['x-user-email']);
        }
        if (req.headers['x-user-role']) {
          proxyReq.setHeader('x-user-role', req.headers['x-user-role']);
        }
      },
      error: (err, req, res: any) => {
        logger.error(`Proxy error connecting to ${targetUrl}:`, err);
        if (!res.headersSent) {
          res.status(503).json({
            success: false,
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: `Service at ${targetUrl} is unavailable`,
              details: err.message,
            },
          });
        }
      },
    },
  });
}

// Microservice Route Mounts
app.use('/api/auth', makeProxy(services.user + '/api/auth'));
app.use('/api/users', makeProxy(services.user + '/api/users'));
app.use('/api/products', makeProxy(services.product + '/api/products'));
app.use('/api/categories', makeProxy(services.product + '/api/categories'));
app.use('/api/cart', makeProxy(services.cart + '/api/cart'));
app.use('/api/orders', makeProxy(services.order + '/api/orders'));
app.use('/api/payments', makeProxy(services.payment + '/api/payments'));
app.use('/api/notifications', makeProxy(services.notification + '/api/notifications'));

// Catch-all 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.originalUrl} not found on Gateway` },
    timestamp: new Date().toISOString(),
  });
});

app.listen(PORT, () => {
  logger.info(`🚀 API Gateway running on port ${PORT}`);
  logger.info(`📖 Interactive Docs available at http://localhost:${PORT}/docs`);
  logger.info(`📊 Visual Dashboard available at http://localhost:${PORT}/dashboard`);
});

export default app;
