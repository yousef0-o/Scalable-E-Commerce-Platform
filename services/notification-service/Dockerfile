# Multi-stage Dockerfile for Notification Service
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY tsconfig.json ./
COPY packages/shared ./packages/shared
COPY services/notification-service ./services/notification-service

RUN npm ci
RUN npm run build --workspace=@ecommerce/shared
RUN npm run build --workspace=@ecommerce/notification-service

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
COPY packages/shared/package*.json ./packages/shared/
COPY services/notification-service/package*.json ./services/notification-service/

RUN npm ci --only=production

COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/services/notification-service/dist ./services/notification-service/dist

EXPOSE 3006
CMD ["node", "services/notification-service/dist/index.js"]
