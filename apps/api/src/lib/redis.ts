import Redis from 'ioredis';
import { env } from '../config/env';
import { logger } from './logger';

let redisClient: Redis | null = null;
let redisAvailable = false;

export function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  try {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      enableOfflineQueue: false,
      retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1000)),
    });

    redisClient.on('ready', () => {
      redisAvailable = true;
      logger.info('Redis connected');
    });

    redisClient.on('error', (err) => {
      redisAvailable = false;
      logger.warn('Redis unavailable — continuing with degraded caching', { error: err.message });
    });

    redisClient.on('close', () => {
      redisAvailable = false;
    });

    redisClient.connect().catch(() => {
      redisAvailable = false;
    });
  } catch (err) {
    logger.warn('Failed to initialize Redis client', { error: (err as Error).message });
    return null;
  }
  return redisClient;
}

export function isRedisReady(): boolean {
  return redisAvailable && redisClient?.status === 'ready';
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!isRedisReady() || !redisClient) return null;
  try {
    const raw = await redisClient.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 120): Promise<void> {
  if (!isRedisReady() || !redisClient) return;
  try {
    await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch {
    // Non-fatal cache write failure
  }
}

export async function cacheDeletePattern(pattern: string): Promise<void> {
  if (!isRedisReady() || !redisClient) return;
  try {
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(...keys);
    }
  } catch {
    // Non-fatal
  }
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    redisAvailable = false;
  }
}
