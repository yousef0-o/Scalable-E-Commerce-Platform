import { Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import { ZodSchema, ZodError } from 'zod';
import { AuthenticatedRequest, AuthenticatedUserPayload, ApiResponse, UserRole } from '../types';

export const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-ecommerce-jwt-key-change-in-prod-12345';

// Correlation ID Tracking Middleware
export function correlationMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const correlationId = (req.headers['x-correlation-id'] as string) || uuidv4();
  req.correlationId = correlationId;
  res.setHeader('x-correlation-id', correlationId);
  next();
}

// Authentication Middleware
export function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  // Check for identity headers forwarded by API Gateway first
  const forwardedUserId = req.headers['x-user-id'] as string;
  const forwardedEmail = req.headers['x-user-email'] as string;
  const forwardedRole = req.headers['x-user-role'] as UserRole;

  if (forwardedUserId && forwardedEmail && forwardedRole) {
    req.user = {
      userId: forwardedUserId,
      email: forwardedEmail,
      role: forwardedRole,
    };
    return next();
  }

  // Fallback to Bearer token verification
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required. Missing Bearer token.' },
      timestamp: new Date().toISOString(),
      correlationId: req.correlationId,
    } as ApiResponse);
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthenticatedUserPayload;
    req.user = decoded;
    next();
  } catch (err: any) {
    return res.status(401).json({
      success: false,
      error: { code: 'INVALID_TOKEN', message: 'Invalid or expired token', details: err.message },
      timestamp: new Date().toISOString(),
      correlationId: req.correlationId,
    } as ApiResponse);
  }
}

// Optional Auth Middleware (allows unauthenticated or authenticated)
export function optionalAuthMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as AuthenticatedUserPayload;
      req.user = decoded;
    } catch {
      // Ignore invalid token in optional auth
    }
  }
  next();
}

// Role-Based Access Control
export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
        timestamp: new Date().toISOString(),
        correlationId: req.correlationId,
      } as ApiResponse);
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: `Access denied. Requires one of roles: [${roles.join(', ')}]` },
        timestamp: new Date().toISOString(),
        correlationId: req.correlationId,
      } as ApiResponse);
    }

    next();
  };
}

// Zod Validation Middleware
export function validateBody(schema: ZodSchema) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request payload',
            details: error.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
          },
          timestamp: new Date().toISOString(),
          correlationId: req.correlationId,
        } as ApiResponse);
      }
      next(error);
    }
  };
}

// Centralized Error Handling Middleware
export function errorHandler(err: any, req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const statusCode = err.statusCode || (err.status ? err.status : 500);
  const message = err.message || 'Internal Server Error';

  console.error(`[Error] [${req.method} ${req.originalUrl}] [Corr:${req.correlationId}]:`, err);

  res.status(statusCode).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message,
      details: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    },
    correlationId: req.correlationId,
    timestamp: new Date().toISOString(),
  } as ApiResponse);
}
