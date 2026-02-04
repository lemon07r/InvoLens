import { describe, expect, test } from 'bun:test';
import app from '../../apps/api/src/index';

const appFetch = app.fetch as (req: Request) => Promise<Response>;

describe('Health API', () => {
  describe('GET /api/health', () => {
    test('returns 200 status', async () => {
      const req = new Request('http://localhost:3000/api/health', {
        method: 'GET',
      });

      const res = await appFetch(req);
      expect(res.status).toBe(200);
    });

    test('returns JSON response', async () => {
      const req = new Request('http://localhost:3000/api/health', {
        method: 'GET',
      });

      const res = await appFetch(req);
      const contentType = res.headers.get('content-type');
      expect(contentType).toContain('application/json');
    });

    test('includes status field', async () => {
      const req = new Request('http://localhost:3000/api/health', {
        method: 'GET',
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(data.status).toBeDefined();
      expect(['ok', 'healthy'].includes(data.status.toLowerCase())).toBe(true);
    });
  });

  describe('GET /', () => {
    test('returns API info', async () => {
      const req = new Request('http://localhost:3000/', {
        method: 'GET',
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.name).toBe('InvoLens API');
      expect(data.version).toBeDefined();
    });
  });

  describe('Not Found Handler', () => {
    test('returns 404 for unknown endpoints', async () => {
      const req = new Request('http://localhost:3000/api/nonexistent', {
        method: 'GET',
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.error.code).toBe('NOT_FOUND');
    });
  });

  describe('CORS Headers', () => {
    test('includes CORS headers on OPTIONS request', async () => {
      const req = new Request('http://localhost:3000/api/health', {
        method: 'OPTIONS',
        headers: {
          'Origin': 'http://localhost:5173',
          'Access-Control-Request-Method': 'GET',
        },
      });

      const res = await appFetch(req);
      const allowOrigin = res.headers.get('access-control-allow-origin');

      expect(allowOrigin).toBeTruthy();
    });

    test('exposes X-Request-Id header', async () => {
      const req = new Request('http://localhost:3000/api/health', {
        method: 'GET',
        headers: {
          'Origin': 'http://localhost:5173',
        },
      });

      const res = await appFetch(req);
      const exposeHeaders = res.headers.get('access-control-expose-headers');

      expect(exposeHeaders?.includes('X-Request-Id')).toBe(true);
    });
  });

  describe('Request ID Middleware', () => {
    test('generates request ID for each request', async () => {
      const req = new Request('http://localhost:3000/api/health', {
        method: 'GET',
      });

      const res = await appFetch(req);
      const requestId = res.headers.get('x-request-id');

      expect(requestId).toBeTruthy();
    });

    test('generates unique request IDs', async () => {
      const ids = new Set<string>();

      for (let i = 0; i < 10; i++) {
        const req = new Request('http://localhost:3000/api/health', {
          method: 'GET',
        });

        const res = await appFetch(req);
        const requestId = res.headers.get('x-request-id');
        if (requestId) {
          ids.add(requestId);
        }
      }

      expect(ids.size).toBe(10);
    });
  });

  describe('Secure Headers', () => {
    test('includes X-Content-Type-Options header', async () => {
      const req = new Request('http://localhost:3000/api/health', {
        method: 'GET',
      });

      const res = await appFetch(req);
      const header = res.headers.get('x-content-type-options');

      expect(header).toBe('nosniff');
    });
  });
});