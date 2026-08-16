export const swaggerDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Scalable Microservices E-Commerce Platform API',
    version: '1.0.0',
    description: 'Centralized API documentation for all downstream microservices (Auth, Catalog, Cart, Order, Payment, Notification).',
  },
  servers: [
    {
      url: 'http://localhost:8000',
      description: 'API Gateway Entrypoint',
    },
  ],
  tags: [
    { name: 'Auth & Users', description: 'User authentication, registration, profiles, and addresses' },
    { name: 'Product Catalog', description: 'Product listings, categories, inventory, and stock reservation' },
    { name: 'Shopping Cart', description: 'User & guest cart management and checkout preparation' },
    { name: 'Orders', description: 'Order placement, status tracking, and lifecycle management' },
    { name: 'Payments', description: 'Payment processing, idempotency keys, and refunds' },
    { name: 'Notifications', description: 'Notification audit logs and communication history' },
  ],
  paths: {
    '/api/auth/register': {
      post: {
        tags: ['Auth & Users'],
        summary: 'Register a new user account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'firstName', 'lastName'],
                properties: {
                  email: { type: 'string', example: 'alex@example.com' },
                  password: { type: 'string', example: 'Secret123!' },
                  firstName: { type: 'string', example: 'Alex' },
                  lastName: { type: 'string', example: 'Mercer' },
                  role: { type: 'string', enum: ['CUSTOMER', 'ADMIN'], default: 'CUSTOMER' },
                  phone: { type: 'string', example: '+1-555-0199' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'User registered and tokens returned' },
          409: { description: 'Email already exists' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth & Users'],
        summary: 'User login to acquire JWT access token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'alex@example.com' },
                  password: { type: 'string', example: 'Secret123!' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Login successful' },
          401: { description: 'Invalid credentials' },
        },
      },
    },
    '/api/users/profile': {
      get: {
        tags: ['Auth & Users'],
        summary: 'Get current user profile and saved addresses',
        security: [{ BearerAuth: [] }],
        responses: {
          200: { description: 'User profile data' },
          401: { description: 'Unauthorized' },
        },
      },
    },
    '/api/products': {
      get: {
        tags: ['Product Catalog'],
        summary: 'List products with filters, search, and pagination',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'minPrice', in: 'query', schema: { type: 'number' } },
          { name: 'maxPrice', in: 'query', schema: { type: 'number' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['price_asc', 'price_desc', 'newest'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: {
          200: { description: 'Paginated product list' },
        },
      },
    },
    '/api/cart': {
      get: {
        tags: ['Shopping Cart'],
        summary: 'Get active shopping cart',
        responses: {
          200: { description: 'Cart details and item totals' },
        },
      },
    },
    '/api/cart/items': {
      post: {
        tags: ['Shopping Cart'],
        summary: 'Add item to cart',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['productId', 'name', 'price', 'quantity'],
                properties: {
                  productId: { type: 'string' },
                  name: { type: 'string' },
                  price: { type: 'number' },
                  quantity: { type: 'integer', default: 1 },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Item added to cart' },
        },
      },
    },
    '/api/orders/checkout': {
      post: {
        tags: ['Orders'],
        summary: 'Place an order and trigger reservation workflow',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['items', 'shippingAddress'],
                properties: {
                  items: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['productId', 'productName', 'price', 'quantity'],
                      properties: {
                        productId: { type: 'string' },
                        productName: { type: 'string' },
                        price: { type: 'number' },
                        quantity: { type: 'integer' },
                      },
                    },
                  },
                  shippingAddress: {
                    type: 'object',
                    required: ['street', 'city', 'state', 'postalCode', 'country'],
                    properties: {
                      street: { type: 'string' },
                      city: { type: 'string' },
                      state: { type: 'string' },
                      postalCode: { type: 'string' },
                      country: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Order created successfully' },
        },
      },
    },
    '/api/payments/process': {
      post: {
        tags: ['Payments'],
        summary: 'Process payment for an order with idempotency protection',
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'Idempotency-Key', in: 'header', required: false, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['orderId', 'amount'],
                properties: {
                  orderId: { type: 'string' },
                  amount: { type: 'number' },
                  currency: { type: 'string', default: 'USD' },
                  method: { type: 'string', enum: ['CREDIT_CARD', 'PAYPAL', 'STRIPE_SIMULATOR', 'APPLE_PAY'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Payment succeeded' },
          402: { description: 'Payment declined' },
        },
      },
    },
    '/health': {
      get: {
        tags: ['Health & Diagnostics'],
        summary: 'Aggregated health check across all microservices',
        responses: {
          200: { description: 'All microservices operational' },
          503: { description: 'One or more microservices degraded' },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
};
