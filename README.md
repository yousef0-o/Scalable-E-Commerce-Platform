# 🛒 Scalable Backend E-Commerce Platform (Microservices Architecture)

A production-grade, distributed e-commerce backend platform built using **Microservices Architecture**, **Docker containerization**, **API Gateway routing**, **Event-Driven Pub/Sub messaging**, and **Polyglot Database persistence**.

---

## 🏛️ System Architecture

```
                                      ┌───────────────────────┐
                                      │   Client / Frontend   │
                                      └───────────┬───────────┘
                                                  │
                                                  ▼
                                      ┌───────────────────────┐
                                      │  API Gateway (:8000)  │
                                      │  - Centralized Proxy  │
                                      │  - Rate Limiting      │
                                      │  - Auth Forwarding    │
                                      │  - Swagger Docs UI    │
                                      │  - Live Dashboard     │
                                      └───────────┬───────────┘
                                                  │
       ┌────────────────────┬─────────────────────┼────────────────────┬────────────────────┐
       │                    │                     │                    │                    │
       ▼                    ▼                     ▼                    ▼                    ▼
┌──────────────┐     ┌──────────────┐      ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│ User Service │     │Product Service     │ Cart Service │     │ Order Service│     │Payment Service│
│   (:3001)    │     │   (:3002)    │      │   (:3003)    │     │   (:3004)    │     │   (:3005)    │
└──────┬───────┘     └──────┬───────┘      └──────┬───────┘     └──────┬───────┘     └──────┬───────┘
       │                    │                     │                    │                    │
       │ SQLite/Postgres    │ DB + Redis Cache    │ Redis Store        │ SQLite/Postgres    │ SQLite/Postgres
       │                    │                     │                    │                    │
       └────────────────────┴─────────────────────┼────────────────────┴────────────────────┘
                                                  │
                                                  ▼
                               ┌─────────────────────────────────────┐
                               │   Asynchronous Event Message Bus    │
                               │ (RabbitMQ Topic / In-Memory Bus)    │
                               └──────────────────┬──────────────────┘
                                                  │
                                                  ▼
                                       ┌──────────────────────┐
                                       │ Notification Service │
                                       │       (:3006)        │
                                       │  - SMTP / Mailpit    │
                                       │  - SMS Notifications │
                                       └──────────────────────┘
```

---

## 📦 Microservices Breakdown

| Service | Port | Core Responsibilities | Technology Stack |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `8000` | Single entry point, rate limiting, security headers (Helmet), path-based reverse proxying, JWT verification, unified Swagger OpenAPI docs, and real-time dashboard UI. | Express, http-proxy-middleware, Swagger UI |
| **User Service** | `3001` | Customer & Admin registration, JWT authentication (access + refresh tokens), password hashing with bcrypt, user profiles, address management. | Node.js, Express, SQLite / PostgreSQL, JWT |
| **Product Service**| `3002` | Product catalog CRUD, categories, search with query filters (minPrice, maxPrice, category, sort), atomic stock reservation & release, caching layer. | Node.js, Express, SQLite / PostgreSQL, Redis |
| **Cart Service** | `3003` | User carts and guest session carts, real-time item additions, quantity management, subtotal calculations, guest cart merging upon login. | Node.js, Express, Redis / Memory Store |
| **Order Service** | `3004` | Order checkout Saga orchestration, state machine (`PENDING` ➔ `PAID` ➔ `PROCESSING` ➔ `SHIPPED` ➔ `DELIVERED`), status history audit, cancellation flow. | Node.js, Express, SQLite / PostgreSQL |
| **Payment Service**| `3005` | Payment processing simulation (Stripe / PayPal compatible), **Idempotency Key validation** (prevents double-charging on network retries), refunds. | Node.js, Express, SQLite / PostgreSQL |
| **Notification Service** | `3006` | Asynchronous event consumer listening for `user.registered`, `order.created`, `payment.succeeded`, `order.shipped`, and dispatching formatted HTML emails & SMS logs. | Node.js, Express, Nodemailer / Mailpit, SMS Dispatcher |
| **Shared Library**| N/A | Shared TypeScript contracts, DTO types, Domain Events, EventBus adapter (RabbitMQ + in-memory fallback), structured Winston logger, correlation ID middleware. | TypeScript Workspace `@ecommerce/shared` |

---

## ⚡ Quick Start Guide

### Prerequisites
- Node.js >= 18.x (v20+ recommended)
- npm >= 9.x
- Docker & Docker Compose (optional for containerized deployment)

### 1. Install Monorepo Dependencies
```bash
npm install
```

### 2. Seed Initial Database & Catalog
```bash
npm run seed
```
*This populates sample categories (Electronics, Audio, Wearables, Computers), 6 rich sample products with stock, an Admin account (`admin@ecommerce.local` / `AdminPass123!`), and a Customer account (`customer@ecommerce.local` / `CustomerPass123!`).*

### 3. Start the Microservices Stack
```bash
npm start
```
*Spawns all 6 microservices and the API Gateway concurrently with color-coded log streams.*

### 4. Open Interactive Dashboard & Swagger Docs
- **Interactive Gateway Dashboard**: [http://localhost:8000](http://localhost:8000)
- **Aggregated Swagger / OpenAPI Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Aggregated System Health Check**: [http://localhost:8000/health](http://localhost:8000/health)

---

## 🧪 Automated End-to-End Test Suite

Run the full automated customer journey simulation:
```bash
npm run test:e2e
```

The test script automatically performs:
1. **Aggregated Health Check**: Confirms all 6 microservices report `UP`.
2. **User Registration & Auth**: Registers a fresh user and obtains a signed JWT token.
3. **Address Management**: Adds a delivery address to the profile.
4. **Product Catalog Queries**: Searches products by category and pricing.
5. **Shopping Cart Management**: Adds items to cart, updates quantities, and calculates line totals.
6. **Order Placement**: Executes checkout, reserves inventory, and initializes order in `PENDING` state.
7. **Idempotent Payment Processing**: Charges the order with an `Idempotency-Key` header and validates duplicate retry prevention.
8. **Event Propagation**: Verifies asynchronous domain event bus transitions order status to `PAID`.
9. **Notification Verification**: Checks generated notification audit logs for welcome emails, order receipts, and shipping alerts.

---

## 🐳 Docker & Docker Compose Deployment

To build and run the entire microservice ecosystem inside isolated Docker containers:

```bash
# Build and start all microservices + RabbitMQ + Redis + Mailpit
docker compose up --build
```

### Container Endpoints:
- **API Gateway**: `http://localhost:8000`
- **RabbitMQ Management UI**: `http://localhost:15672` (User: `guest`, Pass: `guest`)
- **Mailpit Email Inspection Web UI**: `http://localhost:8025`
- **Redis Cache**: `localhost:6379`

---

## 📡 API Reference & cURL Samples

### 1. Register User
```bash
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "sarah@example.com",
    "password": "Password123!",
    "firstName": "Sarah",
    "lastName": "Connor",
    "role": "CUSTOMER"
  }'
```

### 2. Login
```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "sarah@example.com",
    "password": "Password123!"
  }'
```

### 3. List Products (with Search & Category Filters)
```bash
curl "http://localhost:8000/api/products?search=Headphones&minPrice=100&sort=price_asc"
```

### 4. Add Item to Shopping Cart
```bash
curl -X POST http://localhost:8000/api/cart/items \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <YOUR_ACCESS_TOKEN>" \
  -d '{
    "productId": "prod-001",
    "name": "Sony WH-1000XM5 Headphones",
    "price": 349.99,
    "quantity": 1
  }'
```

### 5. Checkout & Place Order
```bash
curl -X POST http://localhost:8000/api/orders/checkout \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <YOUR_ACCESS_TOKEN>" \
  -d '{
    "items": [
      {
        "productId": "prod-001",
        "productName": "Sony WH-1000XM5 Headphones",
        "price": 349.99,
        "quantity": 1
      }
    ],
    "shippingAddress": {
      "street": "123 Tech Blvd",
      "city": "San Francisco",
      "state": "CA",
      "postalCode": "94107",
      "country": "USA"
    }
  }'
```

### 6. Process Payment (with Idempotency Protection)
```bash
curl -X POST http://localhost:8000/api/payments/process \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <YOUR_ACCESS_TOKEN>" \
  -H "Idempotency-Key: pay_unique_token_9981" \
  -d '{
    "orderId": "<ORDER_ID>",
    "amount": 349.99,
    "method": "CREDIT_CARD",
    "paymentDetails": {
      "cardNumber": "4242424242424242"
    }
  }'
```

---

## 🔄 Event-Driven Domain Messaging

The platform utilizes a decoupled publish-subscribe pattern with topic-based routing:

```
[User Registration] ────► (user.registered) ────► [Notification Service] (Welcome Email)
                                                 
[Checkout]          ────► (order.created)   ────► [Product Service] (Reserve Stock)
                                            ────► [Notification Service] (Confirmation)

[Payment Success]   ────► (payment.succeeded) ──► [Order Service] (Transition status to PAID)
                                            ────► [Notification Service] (Payment Receipt)

[Order Cancelled]   ────► (order.cancelled) ────► [Product Service] (Restore Stock)
```

---

## 🛠️ CI/CD Pipeline

The `.github/workflows/ci.yml` pipeline automatically executes on every commit and pull request:
1. Provisions ephemeral RabbitMQ and Redis service containers.
2. Builds all TypeScript packages and microservices.
3. Seeds test data into persistent stores.
4. Executes the automated End-to-End test suite (`npm run test:e2e`).
5. Validates multi-stage Docker build files and compose configurations.
