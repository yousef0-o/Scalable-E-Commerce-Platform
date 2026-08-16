import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { UserRepository } from '../models/user.repository';
import {
  AuthenticatedRequest,
  ApiResponse,
  AddressDTO,
  EventType,
} from '@ecommerce/shared';
import { eventBus } from '../index';

export const updateProfileSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  phone: z.string().optional(),
});

export const addAddressSchema = z.object({
  street: z.string().min(1, 'Street is required'),
  city: z.string().min(1, 'City is required'),
  state: z.string().min(1, 'State is required'),
  postalCode: z.string().min(1, 'Postal code is required'),
  country: z.string().min(1, 'Country is required'),
  isDefault: z.boolean().optional(),
});

export class UserController {
  static async getProfile(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const userRecord = await UserRepository.findById(userId);

      if (!userRecord) {
        return res.status(404).json({
          success: false,
          error: { code: 'USER_NOT_FOUND', message: 'User not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      const addresses = await UserRepository.getAddressesByUserId(userId);

      const user = {
        id: userRecord.id,
        email: userRecord.email,
        firstName: userRecord.first_name,
        lastName: userRecord.last_name,
        role: userRecord.role,
        phone: userRecord.phone,
        createdAt: userRecord.created_at,
        updatedAt: userRecord.updated_at,
        addresses,
      };

      return res.status(200).json({
        success: true,
        data: user,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'FETCH_PROFILE_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async updateProfile(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const updatedUser = await UserRepository.update(userId, req.body);

      if (!updatedUser) {
        return res.status(404).json({
          success: false,
          error: { code: 'USER_NOT_FOUND', message: 'User not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      await eventBus.publish(
        EventType.USER_UPDATED,
        { user: updatedUser },
        { correlationId: req.correlationId }
      );

      return res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data: updatedUser,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'UPDATE_PROFILE_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async getAddresses(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const addresses = await UserRepository.getAddressesByUserId(userId);

      return res.status(200).json({
        success: true,
        data: addresses,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'FETCH_ADDRESSES_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async addAddress(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const newAddress: AddressDTO = {
        id: uuidv4(),
        userId,
        street: req.body.street,
        city: req.body.city,
        state: req.body.state,
        postalCode: req.body.postalCode,
        country: req.body.country,
        isDefault: Boolean(req.body.isDefault),
      };

      const saved = await UserRepository.addAddress(newAddress);

      return res.status(201).json({
        success: true,
        message: 'Address added successfully',
        data: saved,
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'ADD_ADDRESS_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }

  static async deleteAddress(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      const addressId = req.params.id;

      const deleted = await UserRepository.deleteAddress(addressId, userId);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Address not found' },
          correlationId: req.correlationId,
          timestamp: new Date().toISOString(),
        } as ApiResponse);
      }

      return res.status(200).json({
        success: true,
        message: 'Address deleted successfully',
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: { code: 'DELETE_ADDRESS_ERROR', message: err.message },
        correlationId: req.correlationId,
        timestamp: new Date().toISOString(),
      } as ApiResponse);
    }
  }
}
