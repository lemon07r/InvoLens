import { describe, expect, test, beforeEach } from 'bun:test';
import { Cache, generateCacheKey, invalidateInvoiceCaches, getCacheStats } from './cache';

describe('Cache', () => {
  let cache: Cache<string>;

  beforeEach(() => {
    cache = new Cache<string>({
      ttl: 1000,
      maxSize: 10,
    });
  });

  describe('basic operations', () => {
    test('set and get value', () => {
      cache.set('key1', 'value1');
      expect(cache.get('key1')).toBe('value1');
    });

    test('returns undefined for missing key', () => {
      expect(cache.get('nonexistent')).toBeUndefined();
    });

    test('delete removes value', () => {
      cache.set('key1', 'value1');
      expect(cache.delete('key1')).toBe(true);
      expect(cache.get('key1')).toBeUndefined();
    });

    test('delete returns false for missing key', () => {
      expect(cache.delete('nonexistent')).toBe(false);
    });

    test('has returns true for existing key', () => {
      cache.set('key1', 'value1');
      expect(cache.has('key1')).toBe(true);
    });

    test('has returns false for missing key', () => {
      expect(cache.has('nonexistent')).toBe(false);
    });

    test('clear removes all values', () => {
      cache.set('key1', 'value1');
      cache.set('key2', 'value2');
      cache.clear();
      expect(cache.size()).toBe(0);
    });

    test('size returns correct count', () => {
      cache.set('key1', 'value1');
      cache.set('key2', 'value2');
      expect(cache.size()).toBe(2);
    });
  });

  describe('expiration', () => {
    test('expired value returns undefined', async () => {
      const shortCache = new Cache<string>({ ttl: 50, maxSize: 10 });
      shortCache.set('key1', 'value1');
      
      await new Promise(resolve => setTimeout(resolve, 60));
      
      expect(shortCache.get('key1')).toBeUndefined();
    });

    test('value available before expiration', () => {
      cache.set('key1', 'value1');
      expect(cache.get('key1')).toBe('value1');
    });

    test('has returns false for expired key', async () => {
      const shortCache = new Cache<string>({ ttl: 50, maxSize: 10 });
      shortCache.set('key1', 'value1');
      
      await new Promise(resolve => setTimeout(resolve, 60));
      
      expect(shortCache.has('key1')).toBe(false);
    });
  });

  describe('max size eviction', () => {
    test('evicts oldest when max size reached', () => {
      for (let i = 0; i < 15; i++) {
        cache.set(`key${i}`, `value${i}`);
      }
      expect(cache.size()).toBeLessThanOrEqual(10);
    });
  });

  describe('deletePattern', () => {
    test('deletes matching keys', () => {
      cache.set('user:1:profile', 'data1');
      cache.set('user:1:settings', 'data2');
      cache.set('user:2:profile', 'data3');
      cache.set('other:key', 'data4');

      const deleted = cache.deletePattern('^user:1:');
      
      expect(deleted).toBe(2);
      expect(cache.get('user:1:profile')).toBeUndefined();
      expect(cache.get('user:1:settings')).toBeUndefined();
      expect(cache.get('user:2:profile')).toBe('data3');
      expect(cache.get('other:key')).toBe('data4');
    });
  });

  describe('getOrSet', () => {
    test('returns cached value without calling factory', async () => {
      cache.set('key1', 'cached');
      let factoryCalled = false;

      const result = await cache.getOrSet('key1', async () => {
        factoryCalled = true;
        return 'fresh';
      });

      expect(result).toBe('cached');
      expect(factoryCalled).toBe(false);
    });

    test('calls factory and caches result for missing key', async () => {
      const result = await cache.getOrSet('key1', async () => 'fresh');

      expect(result).toBe('fresh');
      expect(cache.get('key1')).toBe('fresh');
    });
  });

  describe('stale while revalidate', () => {
    test('identifies stale values', async () => {
      const swrCache = new Cache<string>({
        ttl: 200,
        maxSize: 10,
        staleWhileRevalidate: 100,
      });

      swrCache.set('key1', 'value1');
      
      // Fresh
      let result = swrCache.getWithStale('key1');
      expect(result.value).toBe('value1');
      expect(result.isStale).toBe(false);

      // Wait until stale but not expired
      await new Promise(resolve => setTimeout(resolve, 110));
      
      result = swrCache.getWithStale('key1');
      expect(result.value).toBe('value1');
      expect(result.isStale).toBe(true);
    });
  });

  describe('getStats', () => {
    test('returns cache statistics', () => {
      cache.set('key1', 'value1');
      cache.set('key2', 'value2');

      const stats = cache.getStats();
      expect(stats.size).toBe(2);
    });
  });
});

describe('Cache Utilities', () => {
  describe('generateCacheKey', () => {
    test('joins parts with colon', () => {
      const key = generateCacheKey('invoices', 'workspace-1', 'list');
      expect(key).toBe('invoices:workspace-1:list');
    });

    test('filters undefined values', () => {
      const key = generateCacheKey('invoices', undefined, 'list');
      expect(key).toBe('invoices:list');
    });

    test('handles numbers', () => {
      const key = generateCacheKey('page', 1, 'size', 20);
      expect(key).toBe('page:1:size:20');
    });
  });

  describe('getCacheStats', () => {
    test('returns stats for all caches', () => {
      const stats = getCacheStats();
      
      expect(stats.invoiceList).toBeDefined();
      expect(stats.invoiceDetail).toBeDefined();
      expect(stats.exportFields).toBeDefined();
      expect(stats.embeddings).toBeDefined();
    });
  });
});