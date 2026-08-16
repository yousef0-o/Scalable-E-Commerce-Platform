# Multi-stage Dockerfile for Product Service
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY tsconfig.json ./
COPY packages/shared ./packages/shared
COPY services/product-service ./services/product-service

RUN npm ci
RUN npm run build --workspace=@ecommerce/shared
RUN npm run build --workspace=@ecommerce/product-service

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
COPY packages/shared/package*.json ./packages/shared/
COPY services/product-service/package*.json ./services/product-service/

RUN npm ci --only=production

COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/services/product-service/dist ./services/product-service/dist

EXPOSE 3002
CMD ["node", "services/product-service/dist/index.js"]
