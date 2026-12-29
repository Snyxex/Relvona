import Redis from "ioredis";
import { logger } from "../observability/logger.js";

const CACHE_CHANNEL = "relvona:cache:invalidate";

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

export class TtlCache<V> {
  private readonly store = new Map<string, CacheEntry<V>>();
  private readonly inflight = new Map<string, Promise<V>>();

  constructor(
    readonly namespace: string,
    private readonly ttlMs: number,
    private readonly maxEntries = 1000,
  ) {
    registerCacheNamespace(namespace, (key) => {
      if (key) {
        if (key.endsWith("*")) this.invalidatePrefix(key.slice(0, -1));
        else this.store.delete(key);
      } else {
        this.store.clear();
      }
    });
  }

  get(key: string): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh insertion order for LRU eviction.
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V): void {
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
    while (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

  async getOrLoad(key: string, loader: () => Promise<V>): Promise<V> {
    const hit = this.get(key);
    if (hit !== undefined) return hit;

    const pending = this.inflight.get(key);
    if (pending) return pending;

    const promise = loader()
      .then((value) => {
        this.set(key, value);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });
    this.inflight.set(key, promise);
    return promise;
  }

  invalidate(key?: string, broadcast = true): void {
    if (key) {
      if (key.endsWith("*")) this.invalidatePrefix(key.slice(0, -1));
      else this.store.delete(key);
    } else {
      this.store.clear();
    }
    if (broadcast) {
      publishCacheInvalidation(this.namespace, key);
    }
  }

  invalidatePrefix(prefix: string): void {
    for (const existingKey of this.store.keys()) {
      if (existingKey.startsWith(prefix)) {
        this.store.delete(existingKey);
      }
    }
  }

  get size(): number {
    return this.store.size;
  }
}

type Invalidator = (key?: string) => void;
const namespaces = new Map<string, Invalidator[]>();

let pubClient: Redis | null = null;
let subClient: Redis | null = null;
let pubSubInitialized = false;

function registerCacheNamespace(namespace: string, fn: Invalidator): void {
  const list = namespaces.get(namespace) ?? [];
  list.push(fn);
  namespaces.set(namespace, list);
  ensureCachePubSub();
}

function ensureCachePubSub(): void {
  if (pubSubInitialized) return;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl || process.env.NODE_ENV === "test") return;
  pubSubInitialized = true;

  try {
    pubClient = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    subClient = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
    });
    pubClient.on("error", () => undefined);
    subClient.on("error", () => undefined);

    subClient.on("message", (_channel, rawMessage) => {
      try {
        const parsed = JSON.parse(rawMessage) as {
          namespace?: string;
          key?: string;
        };
        if (!parsed.namespace) return;
        const handlers = namespaces.get(parsed.namespace);
        if (!handlers) return;
        for (const handler of handlers) handler(parsed.key);
      } catch {
        // Ignore malformed cache invalidation frames.
      }
    });

    void subClient
      .connect()
      .then(() => subClient?.subscribe(CACHE_CHANNEL))
      .catch(() => {
        logger.warn("cache.pubsub_subscribe_skipped");
      });
  } catch {
    pubClient = null;
    subClient = null;
  }
}

export function publishCacheInvalidation(
  namespace: string,
  key?: string,
): void {
  if (!pubClient || pubClient.status !== "ready") return;
  void pubClient
    .publish(CACHE_CHANNEL, JSON.stringify({ namespace, key }))
    .catch(() => undefined);
}

export async function closeCachePubSub(): Promise<void> {
  const clients = [pubClient, subClient].filter(Boolean) as Redis[];
  pubClient = null;
  subClient = null;
  pubSubInitialized = false;
  await Promise.allSettled(
    clients.map((client) => client.quit().catch(() => client.disconnect())),
  );
}
