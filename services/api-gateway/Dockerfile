# Multi-stage Dockerfile for API Gateway
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY tsconfig.json ./
COPY packages/shared ./packages/shared
COPY services/api-gateway ./services/api-gateway

RUN npm ci
RUN npm run build --workspace=@ecommerce/shared
RUN npm run build --workspace=@ecommerce/api-gateway

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
COPY packages/shared/package*.json ./packages/shared/
COPY services/api-gateway/package*.json ./services/api-gateway/

RUN npm ci --only=production

COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/services/api-gateway/dist ./services/api-gateway/dist
COPY --from=builder /app/services/api-gateway/src/dashboard.html ./services/api-gateway/dist/dashboard.html

EXPOSE 8000
CMD ["node", "services/api-gateway/dist/index.js"]
