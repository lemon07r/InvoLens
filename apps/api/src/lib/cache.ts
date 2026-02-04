interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleAt?: number;
}

interface CacheOptions {
  ttl: number;
  maxSize?: number;
  staleWhileRevalidate?: number;
}

export class Cache<T> {
  private store: Map<string, CacheEntry<T>> = new Map();
  private readonly ttl: number;
  private readonly maxSize: number;
  private readonly staleWhileRevalidate: number;
  private revalidatingKeys: Set<string> = new Set();

  constructor(options: CacheOptions) {
    this.ttl = options.ttl;
    this.maxSize = options.maxSize || 1000;
    this.staleWhileRevalidate = options.staleWhileRevalidate || 0;

    setInterval(() => this.cleanup(), 60000);
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;

    const now = Date.now();
    
    if (entry.expiresAt < now) {
      this.store.delete(key);
      return undefined;
    }

    return entry.value;
  }

  getWithStale(key: string): { value: T | undefined; isStale: boolean } {
    const entry = this.store.get(key);
    if (!entry) return { value: undefined, isStale: false };

    const now = Date.now();

    if (entry.expiresAt < now) {
      this.store.delete(key);
      return { value: undefined, isStale: false };
    }

    const isStale = entry.staleAt ? entry.staleAt < now : false;
    return { value: entry.value, isStale };
  }

  set(key: string, value: T, customTtl?: number): void {
    if (this.store.size >= this.maxSize) {
      this.evictOldest();
    }

    const ttl = customTtl || this.ttl;
    const now = Date.now();

    this.store.set(key, {
      value,
      expiresAt: now + ttl,
      staleAt: this.staleWhileRevalidate > 0 ? now + (ttl - this.staleWhileRevalidate) : undefined,
    });
  }

  delete(key: string): boolean {
    return this.store.delete(key);
  }

  deletePattern(pattern: string): number {
    let count = 0;
    const regex = new RegExp(pattern);
    
    for (const key of this.store.keys()) {
      if (regex.test(key)) {
        this.store.delete(key);
        count++;
      }
    }
    
    return count;
  }

  clear(): void {
    this.store.clear();
  }

  has(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;
    
    if (entry.expiresAt < Date.now()) {
      this.store.delete(key);
      return false;
    }
    
    return true;
  }

  size(): number {
    return this.store.size;
  }

  async getOrSet(key: string, factory: () => Promise<T>, customTtl?: number): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const value = await factory();
    this.set(key, value, customTtl);
    return value;
  }

  async getOrSetWithRevalidate(
    key: string,
    factory: () => Promise<T>,
    customTtl?: number
  ): Promise<T> {
    const { value, isStale } = this.getWithStale(key);

    if (value !== undefined) {
      if (isStale && !this.revalidatingKeys.has(key)) {
        this.revalidatingKeys.add(key);
        factory()
          .then((newValue) => {
            this.set(key, newValue, customTtl);
          })
          .finally(() => {
            this.revalidatingKeys.delete(key);
          });
      }
      return value;
    }

    const newValue = await factory();
    this.set(key, newValue, customTtl);
    return newValue;
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt < now) {
        this.store.delete(key);
      }
    }
  }

  private evictOldest(): void {
    const sortedEntries = [...this.store.entries()].sort(
      (a, b) => a[1].expiresAt - b[1].expiresAt
    );

    const toEvict = Math.ceil(this.maxSize * 0.1);
    for (let i = 0; i < toEvict && i < sortedEntries.length; i++) {
      this.store.delete(sortedEntries[i][0]);
    }
  }

  getStats(): { size: number; hitRate?: number } {
    return {
      size: this.store.size,
    };
  }
}

export const invoiceListCache = new Cache<unknown>({
  ttl: 5 * 60 * 1000, // 5 minutes
  maxSize: 500,
  staleWhileRevalidate: 60 * 1000, // 1 minute
});

export const invoiceDetailCache = new Cache<unknown>({
  ttl: 10 * 60 * 1000, // 10 minutes
  maxSize: 1000,
});

export const exportFieldsCache = new Cache<unknown>({
  ttl: 60 * 60 * 1000, // 1 hour
  maxSize: 10,
});

export const embeddingCache = new Cache<number[]>({
  ttl: 24 * 60 * 60 * 1000, // 24 hours
  maxSize: 10000,
});

export function generateCacheKey(...parts: (string | number | undefined)[]): string {
  return parts.filter((p) => p !== undefined).join(':');
}

export function invalidateInvoiceCaches(invoiceId: string, workspaceId: string): void {
  invoiceDetailCache.delete(generateCacheKey('invoice', workspaceId, invoiceId));
  invoiceListCache.deletePattern(`^invoices:${workspaceId}:`);
}

export function getCacheStats(): Record<string, { size: number }> {
  return {
    invoiceList: invoiceListCache.getStats(),
    invoiceDetail: invoiceDetailCache.getStats(),
    exportFields: exportFieldsCache.getStats(),
    embeddings: embeddingCache.getStats(),
  };
}