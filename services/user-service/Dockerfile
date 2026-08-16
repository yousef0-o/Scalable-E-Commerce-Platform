# Multi-stage Dockerfile for User Service
FROM node:20-alpine AS builder

WORKDIR /app

# Copy root workspace configs
COPY package*.json ./
COPY tsconfig.json ./
COPY packages/shared ./packages/shared
COPY services/user-service ./services/user-service

RUN npm ci
RUN npm run build --workspace=@ecommerce/shared
RUN npm run build --workspace=@ecommerce/user-service

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
COPY packages/shared/package*.json ./packages/shared/
COPY services/user-service/package*.json ./services/user-service/

RUN npm ci --only=production

COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/services/user-service/dist ./services/user-service/dist

EXPOSE 3001
CMD ["node", "services/user-service/dist/index.js"]
