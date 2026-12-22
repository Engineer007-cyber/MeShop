import { env } from './env.js';

/**
 * Small cache facade (NFR-1.3): Redis when REDIS_URL is configured,
 * otherwise an in-process TTL map so the app still runs without Redis.
 */
class MemoryCache {
  constructor() {
    this.store = new Map();
  }
  async get(key) {
    const hit = this.store.get(key);
    if (!hit) return null;
    if (hit.expires < Date.now()) {
      this.store.delete(key);
      return null;
    }
    return hit.value;
  }
  async set(key, value, ttlSeconds) {
    this.store.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
  }
  async delPrefix(prefix) {
    for (const key of this.store.keys()) if (key.startsWith(prefix)) this.store.delete(key);
  }
}

class RedisCache {
  constructor(client) {
    this.client = client;
  }
  async get(key) {
    try {
      const raw = await this.client.get(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  async set(key, value, ttlSeconds) {
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      /* cache failures must never break requests */
    }
  }
  async delPrefix(prefix) {
    try {
      let cursor = '0';
      do {
        const [next, keys] = await this.client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 200);
        cursor = next;
        if (keys.length) await this.client.del(...keys);
      } while (cursor !== '0');
    } catch {
      /* ignore */
    }
  }
}

export let cache = new MemoryCache();

export async function initCache() {
  if (!env.redisUrl) {
    console.log('[cache] REDIS_URL not set, using in-memory cache');
    return;
  }
  const { Redis } = await import('ioredis');
  const client = new Redis(env.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
  client.on('error', (err) => console.error('[cache] Redis error:', err.message));
  try {
    await client.connect();
    cache = new RedisCache(client);
    console.log('[cache] Redis connected');
  } catch (err) {
    console.error('[cache] Redis unavailable, falling back to memory:', err.message);
  }
}

/** Returns cached value for key or computes, stores and returns it. */
export async function remember(key, ttlSeconds, compute) {
  const hit = await cache.get(key);
  if (hit !== null) return hit;
  const value = await compute();
  await cache.set(key, value, ttlSeconds);
  return value;
}

export const invalidateCatalog = () => Promise.all([cache.delPrefix('products:'), cache.delPrefix('categories:')]);
