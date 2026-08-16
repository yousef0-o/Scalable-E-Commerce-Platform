# Multi-stage Dockerfile for Payment Service
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY tsconfig.json ./
COPY packages/shared ./packages/shared
COPY services/payment-service ./services/payment-service

RUN npm ci
RUN npm run build --workspace=@ecommerce/shared
RUN npm run build --workspace=@ecommerce/payment-service

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
COPY packages/shared/package*.json ./packages/shared/
COPY services/payment-service/package*.json ./services/payment-service/

RUN npm ci --only=production

COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/services/payment-service/dist ./services/payment-service/dist

EXPOSE 3005
CMD ["node", "services/payment-service/dist/index.js"]
