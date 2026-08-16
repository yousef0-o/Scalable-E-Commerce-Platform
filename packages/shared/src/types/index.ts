import { Request } from 'express';

// ==========================================
// User & Auth Types
// ==========================================
export type UserRole = 'CUSTOMER' | 'ADMIN';

export interface UserDTO {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AddressDTO {
  id: string;
  userId: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault?: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  user: UserDTO;
}

export interface AuthenticatedUserPayload {
  userId: string;
  email: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUserPayload;
  correlationId?: string;
}

// ==========================================
// Product Catalog & Inventory Types
// ==========================================
export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

export interface ProductDTO {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  currency: string;
  sku: string;
  stock: number;
  imageUrl?: string;
  categoryId: string;
  category?: CategoryDTO;
  tags?: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockReservationItem {
  productId: string;
  quantity: number;
}

// ==========================================
// Shopping Cart Types
// ==========================================
export interface CartItemDTO {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  sku?: string;
  subtotal: number;
}

export interface CartDTO {
  id: string;
  userId?: string;
  sessionId?: string;
  items: CartItemDTO[];
  totalItems: number;
  totalAmount: number;
  updatedAt: string;
}

// ==========================================
// Order Types
// ==========================================
export type OrderStatus =
  | 'PENDING'
  | 'PAYMENT_PENDING'
  | 'PAID'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export interface OrderItemDTO {
  id: string;
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface ShippingAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface OrderDTO {
  id: string;
  userId: string;
  status: OrderStatus;
  items: OrderItemDTO[];
  totalAmount: number;
  currency: string;
  shippingAddress: ShippingAddress;
  paymentId?: string;
  trackingNumber?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// Payment Types
// ==========================================
export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
export type PaymentMethod = 'CREDIT_CARD' | 'PAYPAL' | 'STRIPE_SIMULATOR' | 'APPLE_PAY';

export interface PaymentDTO {
  id: string;
  orderId: string;
  userId: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  transactionId: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// Notification Types
// ==========================================
export type NotificationType =
  | 'USER_WELCOME'
  | 'ORDER_CONFIRMATION'
  | 'PAYMENT_RECEIPT'
  | 'ORDER_SHIPPED'
  | 'ORDER_CANCELLED';

export type NotificationChannel = 'EMAIL' | 'SMS' | 'PUSH';

export interface NotificationLogDTO {
  id: string;
  userId: string;
  recipient: string;
  channel: NotificationChannel;
  type: NotificationType;
  subject: string;
  body: string;
  status: 'SENT' | 'FAILED';
  metadata?: Record<string, unknown>;
  createdAt: string;
}

// ==========================================
// API Response Wrapper Types
// ==========================================
export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code?: string;
    message: string;
    details?: unknown;
  };
  correlationId?: string;
  timestamp: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
