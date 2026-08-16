import { Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { UserRepository } from '../models/user.repository';
import {
  AuthenticatedRequest,
  ApiResponse,
  AuthTokens,
  EventType,
  UserRegisteredPayload,
  JWT_SECRET,
} from '@ecommerce/shared';
import { eventBus } from '../index';

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  role: z.enum(['CUSTOMER', 'ADMIN']).optional().default('CUSTOMER'),
  phone: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, 'Password is required'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export class AuthController {
  static async register(req: AuthenticatedRequest, res: Response) {
    try {
      const { email, password, firstName, lastName, role, phone } = req.body;

      const existingUser = await UserRepository.findByEmail(email);
      if (existingUser) {
        return res.status(409).json({
          success: false,
          error: { code: 'USER_ALREADY_EXISTS', message: 'A user with this email already exists' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);
      const userId = uuidv4();

      const user = await UserRepository.create({
        id: userId,
        email,
        passwordHash,
        firstName,
        lastName,
        role: role || 'CUSTOMER',
        phone,
      });

      // Generate Tokens
      const accessToken = jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
      );
      const refreshToken = uuidv4();
      const refreshExpires = new Date();
      refreshExpires.setDate(refreshExpires.getDate() + 30);
      await UserRepository.saveRefreshToken(refreshToken, user.id, refreshExpires);

      // Publish UserRegistered Domain Event
      await eventBus.publish<UserRegisteredPayload>(
        EventType.USER_REGISTERED,
        { user },
        { correlationId: req.correlationId }
      );

      const authTokens: AuthTokens = {
        accessToken,
        refreshToken,
        expiresIn: '7d',
        user,
      };

      return res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: authTokens,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<AuthTokens>);
    } catch (err: any) {
      console.error('[AuthController.register] Error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'REGISTRATION_FAILED', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async login(req: AuthenticatedRequest, res: Response) {
    try {
      const { email, password } = req.body;

      const userRecord = await UserRepository.findByEmail(email);
      if (!userRecord) {
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      const isMatch = await bcrypt.compare(password, userRecord.password_hash);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      const user = {
        id: userRecord.id,
        email: userRecord.email,
        firstName: userRecord.first_name,
        lastName: userRecord.last_name,
        role: userRecord.role,
        phone: userRecord.phone,
        createdAt: userRecord.created_at,
        updatedAt: userRecord.updated_at,
      };

      const accessToken = jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: '7d' }
      );
      const refreshToken = uuidv4();
      const refreshExpires = new Date();
      refreshExpires.setDate(refreshExpires.getDate() + 30);
      await UserRepository.saveRefreshToken(refreshToken, user.id, refreshExpires);

      const authTokens: AuthTokens = {
        accessToken,
        refreshToken,
        expiresIn: '7d',
        user,
      };

      return res.status(200).json({
        success: true,
        message: 'Login successful',
        data: authTokens,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse<AuthTokens>);
    } catch (err: any) {
      console.error('[AuthController.login] Error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'LOGIN_FAILED', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async refresh(req: AuthenticatedRequest, res: Response) {
    try {
      const { refreshToken } = req.body;
      const record = await UserRepository.findRefreshToken(refreshToken);
      if (!record || new Date(record.expires_at) < new Date()) {
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token expired or invalid' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      const userRecord = await UserRepository.findById(record.user_id);
      if (!userRecord) {
        return res.status(404).json({
          success: false,
          error: { code: 'USER_NOT_FOUND', message: 'User does not exist' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      const accessToken = jwt.sign(
        { userId: userRecord.id, email: userRecord.email, role: userRecord.role },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      return res.status(200).json({
        success: true,
        data: { accessToken, expiresIn: '7d' },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'REFRESH_FAILED', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }
}
