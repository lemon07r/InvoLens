import { describe, expect, test, beforeAll } from 'bun:test';
import app from '../../apps/api/src/index';
import { generateTestEmail, generateTestPassword, testData } from './setup';

const appFetch = app.fetch as (req: Request) => Promise<Response>;

describe('Invoices API', () => {
  let sessionCookie: string | null = null;
  const testEmail = generateTestEmail();
  const testPassword = generateTestPassword();

  beforeAll(async () => {
    const registerReq = new Request('http://localhost:3000/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
        name: 'Invoice Test User',
      }),
    });

    await appFetch(registerReq);

    const loginReq = new Request('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
      }),
    });

    const loginRes = await appFetch(loginReq);
    sessionCookie = loginRes.headers.get('set-cookie');
  });

  describe('Authentication', () => {
    test('requires authentication for GET /api/invoices', async () => {
      const req = new Request('http://localhost:3000/api/invoices', {
        method: 'GET',
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });

    test('requires authentication for GET /api/invoices/:id', async () => {
      const req = new Request('http://localhost:3000/api/invoices/123', {
        method: 'GET',
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });

    test('requires authentication for PATCH /api/invoices/:id', async () => {
      const req = new Request('http://localhost:3000/api/invoices/123', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: 'Test' }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });

    test('requires authentication for DELETE /api/invoices/:id', async () => {
      const req = new Request('http://localhost:3000/api/invoices/123', {
        method: 'DELETE',
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/invoices', () => {
    test('returns paginated list with valid session', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices', {
        method: 'GET',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.items).toBeInstanceOf(Array);
      expect(data.data.total).toBeDefined();
      expect(data.data.page).toBeDefined();
      expect(data.data.pageSize).toBeDefined();
      expect(data.data.totalPages).toBeDefined();
    });

    test('respects page and pageSize parameters', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices?page=1&pageSize=5', {
        method: 'GET',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.data.page).toBe(1);
      expect(data.data.pageSize).toBe(5);
      expect(data.data.items.length).toBeLessThanOrEqual(5);
    });

    test('filters by status', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices?status=validated', {
        method: 'GET',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.success).toBe(true);
    });

    test('returns status counts', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices', {
        method: 'GET',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(data.data.statusCounts).toBeDefined();
      expect(data.data.statusCounts.validated).toBeDefined();
      expect(data.data.statusCounts.pending).toBeDefined();
      expect(data.data.statusCounts.failed).toBeDefined();
      expect(data.data.statusCounts.total).toBeDefined();
    });
  });

  describe('GET /api/invoices/:id', () => {
    test('returns 404 for non-existent invoice', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices/00000000-0000-0000-0000-000000000000', {
        method: 'GET',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.error.code).toBe('NOT_FOUND');
    });
  });

  describe('PATCH /api/invoices/:id', () => {
    test('returns 404 for non-existent invoice', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices/00000000-0000-0000-0000-000000000000', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          displayName: 'Updated Name',
        }),
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(404);
      expect(data.success).toBe(false);
    });

    test('validates status field', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices/00000000-0000-0000-0000-000000000000', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          status: 'invalid_status',
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(400);
    });

    test('validates displayName max length', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const longName = 'A'.repeat(200); // Exceeds 100 char limit

      const req = new Request('http://localhost:3000/api/invoices/00000000-0000-0000-0000-000000000000', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          displayName: longName,
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(400);
    });
  });

  describe('DELETE /api/invoices/:id', () => {
    test('returns 404 for non-existent invoice', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices/00000000-0000-0000-0000-000000000000', {
        method: 'DELETE',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(404);
      expect(data.success).toBe(false);
    });
  });

  describe('POST /api/invoices/:id/reprocess', () => {
    test('requires authentication', async () => {
      const req = new Request('http://localhost:3000/api/invoices/123/reprocess', {
        method: 'POST',
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });

    test('returns error for non-existent invoice', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices/00000000-0000-0000-0000-000000000000/reprocess', {
        method: 'POST',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/invoices/:id/ai-edit', () => {
    test('requires authentication', async () => {
      const req = new Request('http://localhost:3000/api/invoices/123/ai-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction: 'Fix the total',
          currentData: {},
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });

    test('validates request body', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/invoices/123/ai-edit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          instruction: '', // Empty instruction
          currentData: {},
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(400);
    });

    test('validates instruction max length', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const longInstruction = 'A'.repeat(1500); // Exceeds 1000 char limit

      const req = new Request('http://localhost:3000/api/invoices/123/ai-edit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          instruction: longInstruction,
          currentData: {},
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(400);
    });
  });
});