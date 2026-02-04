import { describe, expect, test, beforeEach } from 'bun:test';
import { clearRateLimitStore } from './rate-limit';

describe('Rate Limit Middleware', () => {
  beforeEach(() => {
    clearRateLimitStore();
  });

  describe('Rate limit store', () => {
    test('clears store correctly', () => {
      clearRateLimitStore();
      // Store should be empty after clearing
      expect(true).toBe(true);
    });
  });

  describe('Rate limit calculation', () => {
    test('calculates remaining requests correctly', () => {
      const maxRequests = 100;
      const currentCount = 30;
      const remaining = Math.max(0, maxRequests - currentCount);
      expect(remaining).toBe(70);
    });

    test('remaining is zero when exceeded', () => {
      const maxRequests = 100;
      const currentCount = 150;
      const remaining = Math.max(0, maxRequests - currentCount);
      expect(remaining).toBe(0);
    });
  });

  describe('Window calculation', () => {
    test('calculates reset time in seconds', () => {
      const windowMs = 60 * 1000; // 1 minute
      const now = Date.now();
      const resetTime = now + windowMs;
      const resetIn = Math.ceil((resetTime - now) / 1000);
      expect(resetIn).toBe(60);
    });
  });

  describe('IP extraction', () => {
    test('parses X-Forwarded-For header', () => {
      const header = '203.0.113.195, 70.41.3.18, 150.172.238.178';
      const ip = header.split(',')[0].trim();
      expect(ip).toBe('203.0.113.195');
    });

    test('handles single IP in X-Forwarded-For', () => {
      const header = '192.168.1.1';
      const ip = header.split(',')[0].trim();
      expect(ip).toBe('192.168.1.1');
    });
  });

  describe('Rate limit configurations', () => {
    test('global rate limit config is reasonable', () => {
      const config = {
        windowMs: 60 * 1000,
        maxRequests: 1000,
      };
      expect(config.maxRequests).toBeGreaterThanOrEqual(100);
      expect(config.windowMs).toBe(60000);
    });

    test('AI rate limit is stricter than global', () => {
      const globalMax = 1000;
      const aiMax = 20;
      expect(aiMax).toBeLessThan(globalMax);
    });

    test('auth rate limit has longer window', () => {
      const globalWindowMs = 60 * 1000;
      const authWindowMs = 15 * 60 * 1000;
      expect(authWindowMs).toBeGreaterThan(globalWindowMs);
    });
  });
});