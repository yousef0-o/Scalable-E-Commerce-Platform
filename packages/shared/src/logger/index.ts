import winston from 'winston';

export function createLogger(serviceName: string) {
  const isProd = process.env.NODE_ENV === 'production';
  const logLevel = process.env.LOG_LEVEL || (isProd ? 'info' : 'debug');

  const customFormat = winston.format.printf(({ level, message, timestamp, correlationId, ...meta }) => {
    const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    const corrStr = correlationId ? ` [Corr:${correlationId}]` : '';
    return `${timestamp} [${serviceName}]${corrStr} ${level.toUpperCase()}: ${message}${metaStr}`;
  });

  return winston.createLogger({
    level: logLevel,
    format: winston.format.combine(
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      winston.format.errors({ stack: true }),
      isProd ? winston.format.json() : winston.format.combine(winston.format.colorize(), customFormat)
    ),
    defaultMeta: { service: serviceName },
    transports: [new winston.transports.Console()],
  });
}
