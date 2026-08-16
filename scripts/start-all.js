const { spawn } = require('child_process');
const path = require('path');

const services = [
  { name: 'USER-SERVICE', script: 'services/user-service/dist/index.js', port: 3001, color: '\x1b[36m' },
  { name: 'PRODUCT-SERVICE', script: 'services/product-service/dist/index.js', port: 3002, color: '\x1b[32m' },
  { name: 'CART-SERVICE', script: 'services/cart-service/dist/index.js', port: 3003, color: '\x1b[33m' },
  { name: 'ORDER-SERVICE', script: 'services/order-service/dist/index.js', port: 3004, color: '\x1b[35m' },
  { name: 'PAYMENT-SERVICE', script: 'services/payment-service/dist/index.js', port: 3005, color: '\x1b[34m' },
  { name: 'NOTIFICATION-SERVICE', script: 'services/notification-service/dist/index.js', port: 3006, color: '\x1b[31m' },
  { name: 'API-GATEWAY', script: 'services/api-gateway/dist/index.js', port: 8000, color: '\x1b[37m\x1b[1m' },
];

const RESET = '\x1b[0m';
const processes = [];

console.log('🚀 Starting Scalable E-Commerce Microservices Stack...\n');

services.forEach((svc) => {
  const env = {
    ...process.env,
    PORT: svc.port,
    NODE_ENV: 'development',
  };

  const scriptPath = path.resolve(__dirname, '..', svc.script);

  const child = spawn(process.execPath, [scriptPath], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line) console.log(`${svc.color}[${svc.name}]${RESET} ${line}`);
    });
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().trim().split('\n');
    lines.forEach((line) => {
      if (line) console.error(`${svc.color}[${svc.name}][ERR]${RESET} ${line}`);
    });
  });

  processes.push(child);
});

process.on('SIGINT', () => {
  console.log('\n🛑 Gracefully shutting down all microservices...');
  processes.forEach((p) => p.kill());
  process.exit();
});

process.on('SIGTERM', () => {
  processes.forEach((p) => p.kill());
  process.exit();
});
