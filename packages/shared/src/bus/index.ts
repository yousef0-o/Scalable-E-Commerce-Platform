import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import amqp from 'amqplib';
import sqlite3 from 'sqlite3';
import path from 'path';
import fs from 'fs';
import { DomainEvent, EventType } from '../events';

export interface IEventBus {
  publish<T>(eventType: EventType, payload: T, metadata?: Partial<DomainEvent<T>>): Promise<void>;
  subscribe<T>(eventType: EventType, handler: (event: DomainEvent<T>) => Promise<void> | void): Promise<void>;
  close(): Promise<void>;
}

// Global in-memory bus emitter for same-process orchestration
const globalInMemoryEmitter = new EventEmitter();
globalInMemoryEmitter.setMaxListeners(100);

export class InMemoryEventBus implements IEventBus {
  private serviceName: string;

  constructor(serviceName: string) {
    this.serviceName = serviceName;
  }

  async publish<T>(eventType: EventType, payload: T, metadata?: Partial<DomainEvent<T>>): Promise<void> {
    const event: DomainEvent<T> = {
      eventId: metadata?.eventId || uuidv4(),
      eventType,
      timestamp: metadata?.timestamp || new Date().toISOString(),
      correlationId: metadata?.correlationId,
      sourceService: this.serviceName,
      payload,
    };

    setImmediate(() => {
      globalInMemoryEmitter.emit(eventType, event);
      globalInMemoryEmitter.emit('*', event);
    });
  }

  async subscribe<T>(eventType: EventType, handler: (event: DomainEvent<T>) => Promise<void> | void): Promise<void> {
    globalInMemoryEmitter.on(eventType, async (event: DomainEvent<T>) => {
      try {
        await handler(event);
      } catch (err) {
        console.error(`[InMemoryEventBus][${this.serviceName}] Error handling event ${eventType}:`, err);
      }
    });
  }

  async close(): Promise<void> {
    // No-op
  }
}

// Cross-Process SQLite Event Bus for multi-service local development without external dependencies
export class CrossProcessEventBus implements IEventBus {
  private serviceName: string;
  private db: sqlite3.Database;
  private handlers = new Map<string, Array<(event: DomainEvent<any>) => Promise<void> | void>>();
  private pollTimer: NodeJS.Timeout | null = null;
  private lastProcessedId = 0;
  private isInitialized = false;

  constructor(serviceName: string) {
    this.serviceName = serviceName;
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, 'events.db');
    this.db = new sqlite3.Database(dbPath);
    this.init();
  }

  private init(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.serialize(() => {
        this.db.run(`
          CREATE TABLE IF NOT EXISTS event_store (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id TEXT NOT NULL,
            event_type TEXT NOT NULL,
            payload TEXT NOT NULL,
            correlation_id TEXT,
            source_service TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )
        `);

        this.db.run(`
          CREATE TABLE IF NOT EXISTS event_offsets (
            service_name TEXT PRIMARY KEY,
            last_id INTEGER DEFAULT 0
          )
        `, (err) => {
          if (err) return reject(err);

          // Get initial offset for this service
          this.db.get(
            `SELECT last_id FROM event_offsets WHERE service_name = ?`,
            [this.serviceName],
            (offsetErr, row: any) => {
              if (offsetErr) return reject(offsetErr);
              if (row) {
                this.lastProcessedId = row.last_id || 0;
              } else {
                // If new service, start from current max ID so it doesn't replay old history unnecessarily
                this.db.get(`SELECT MAX(id) as max_id FROM event_store`, [], (maxErr, maxRow: any) => {
                  this.lastProcessedId = maxRow?.max_id || 0;
                  this.db.run(
                    `INSERT OR REPLACE INTO event_offsets (service_name, last_id) VALUES (?, ?)`,
                    [this.serviceName, this.lastProcessedId]
                  );
                });
              }

              this.isInitialized = true;
              this.startPolling();
              resolve();
            }
          );
        });
      });
    });
  }

  private startPolling() {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      this.pollNewEvents();
    }, 50); // check every 50ms for low latency
  }

  private pollNewEvents() {
    if (!this.isInitialized) return;

    this.db.all(
      `SELECT * FROM event_store WHERE id > ? ORDER BY id ASC LIMIT 50`,
      [this.lastProcessedId],
      async (err, rows: any[]) => {
        if (err || !rows || rows.length === 0) return;

        for (const row of rows) {
          this.lastProcessedId = row.id;
          try {
            const payload = JSON.parse(row.payload);
            const event: DomainEvent<any> = {
              eventId: row.event_id,
              eventType: row.event_type as EventType,
              timestamp: row.created_at,
              correlationId: row.correlation_id || undefined,
              sourceService: row.source_service,
              payload,
            };

            const subscribers = this.handlers.get(row.event_type) || [];
            for (const sub of subscribers) {
              try {
                await sub(event);
              } catch (subErr) {
                console.error(`[CrossProcessEventBus][${this.serviceName}] Handler error:`, subErr);
              }
            }
          } catch (parseErr) {
            console.error(`[CrossProcessEventBus][${this.serviceName}] Event parse error:`, parseErr);
          }
        }

        // Save updated offset
        this.db.run(
          `INSERT OR REPLACE INTO event_offsets (service_name, last_id) VALUES (?, ?)`,
          [this.serviceName, this.lastProcessedId]
        );
      }
    );
  }

  async publish<T>(eventType: EventType, payload: T, metadata?: Partial<DomainEvent<T>>): Promise<void> {
    const eventId = metadata?.eventId || uuidv4();
    const payloadStr = JSON.stringify(payload);
    const correlationId = metadata?.correlationId || null;

    return new Promise((resolve, reject) => {
      this.db.run(
        `INSERT INTO event_store (event_id, event_type, payload, correlation_id, source_service)
         VALUES (?, ?, ?, ?, ?)`,
        [eventId, eventType, payloadStr, correlationId, this.serviceName],
        (err) => {
          if (err) return reject(err);
          // Trigger immediate local poll
          setImmediate(() => this.pollNewEvents());
          resolve();
        }
      );
    });
  }

  async subscribe<T>(eventType: EventType, handler: (event: DomainEvent<T>) => Promise<void> | void): Promise<void> {
    const existing = this.handlers.get(eventType) || [];
    existing.push(handler);
    this.handlers.set(eventType, existing);
  }

  async close(): Promise<void> {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }
}

export class RabbitMQEventBus implements IEventBus {
  private serviceName: string;
  private url: string;
  private exchange: string;
  private connection: any = null;
  private channel: any = null;
  private fallbackBus: CrossProcessEventBus;
  private isConnected = false;

  constructor(serviceName: string, url = 'amqp://localhost:5672', exchange = 'ecommerce.events') {
    this.serviceName = serviceName;
    this.url = url;
    this.exchange = exchange;
    this.fallbackBus = new CrossProcessEventBus(serviceName);
  }

  private async init(): Promise<boolean> {
    if (this.channel && this.isConnected) return true;
    try {
      this.connection = await amqp.connect(this.url);
      this.channel = await this.connection.createChannel();
      await this.channel.assertExchange(this.exchange, 'topic', { durable: true });
      this.isConnected = true;
      console.log(`[RabbitMQ][${this.serviceName}] Connected to RabbitMQ at ${this.url}`);
      return true;
    } catch (err: any) {
      console.warn(`[RabbitMQ][${this.serviceName}] RabbitMQ not connected (${err.message}). Using cross-process SQLite EventBus.`);
      this.isConnected = false;
      return false;
    }
  }

  async publish<T>(eventType: EventType, payload: T, metadata?: Partial<DomainEvent<T>>): Promise<void> {
    const connected = await this.init();
    const event: DomainEvent<T> = {
      eventId: metadata?.eventId || uuidv4(),
      eventType,
      timestamp: metadata?.timestamp || new Date().toISOString(),
      correlationId: metadata?.correlationId,
      sourceService: this.serviceName,
      payload,
    };

    if (connected && this.channel) {
      const routingKey = eventType;
      const message = Buffer.from(JSON.stringify(event));
      this.channel.publish(this.exchange, routingKey, message, {
        persistent: true,
        correlationId: event.correlationId,
        messageId: event.eventId,
      });
    }

    // Always record on cross-process bus
    await this.fallbackBus.publish(eventType, payload, metadata);
  }

  async subscribe<T>(eventType: EventType, handler: (event: DomainEvent<T>) => Promise<void> | void): Promise<void> {
    const connected = await this.init();
    if (connected && this.channel) {
      const queueName = `${this.serviceName}.${eventType}`;
      const q = await this.channel.assertQueue(queueName, { durable: true });
      await this.channel.bindQueue(q.queue, this.exchange, eventType);

      this.channel.consume(q.queue, async (msg: any) => {
        if (msg) {
          try {
            const event: DomainEvent<T> = JSON.parse(msg.content.toString());
            await handler(event);
            this.channel?.ack(msg);
          } catch (err) {
            console.error(`[RabbitMQ][${this.serviceName}] Error handling event ${eventType}:`, err);
            this.channel?.nack(msg, false, false);
          }
        }
      });
    }

    await this.fallbackBus.subscribe(eventType, handler);
  }

  async close(): Promise<void> {
    try {
      if (this.channel) await this.channel.close();
      if (this.connection) await this.connection.close();
    } catch {
      // Ignore
    }
    await this.fallbackBus.close();
  }
}

export function createEventBus(serviceName: string): IEventBus {
  const isRabbitEnabled = process.env.RABBITMQ_ENABLED === 'true';
  const rabbitUrl = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';

  if (isRabbitEnabled) {
    return new RabbitMQEventBus(serviceName, rabbitUrl);
  }
  return new CrossProcessEventBus(serviceName);
}
