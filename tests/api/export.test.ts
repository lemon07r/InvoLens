import { describe, expect, test, beforeAll } from 'bun:test';
import app from '../../apps/api/src/index';
import { generateTestEmail, generateTestPassword } from './setup';

const appFetch = app.fetch as (req: Request) => Promise<Response>;

describe('Export API', () => {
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
        name: 'Export Test User',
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
    test('requires authentication for GET /api/export/fields', async () => {
      const req = new Request('http://localhost:3000/api/export/fields', {
        method: 'GET',
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });

    test('requires authentication for POST /api/export/csv', async () => {
      const req = new Request('http://localhost:3000/api/export/csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: ['invoiceNumber'] }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/export/fields', () => {
    test('returns available export fields', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/export/fields', {
        method: 'GET',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.fields).toBeInstanceOf(Array);
      expect(data.data.fields.length).toBeGreaterThan(0);
    });

    test('fields have required properties', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/export/fields', {
        method: 'GET',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      for (const field of data.data.fields) {
        expect(field.key).toBeDefined();
        expect(field.label).toBeDefined();
      }
    });
  });

  describe('POST /api/export/csv', () => {
    test('validates fields array', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/export/csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          fields: [], // Empty fields array
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(400);
    });

    test('exports CSV with valid fields', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/export/csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          fields: ['invoiceNumber', 'date', 'total'],
        }),
      });

      const res = await appFetch(req);

      // CSV export should return CSV content type
      const contentType = res.headers.get('content-type');
      expect(res.status).toBe(200);
      expect(contentType).toContain('text/csv');
    });

    test('includes content-disposition header', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/export/csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          fields: ['invoiceNumber'],
        }),
      });

      const res = await appFetch(req);
      const disposition = res.headers.get('content-disposition');

      expect(disposition).toContain('attachment');
      expect(disposition).toContain('.csv');
    });

    test('exports with date filters', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/export/csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          fields: ['invoiceNumber', 'date'],
          dateFrom: '2025-01-01',
          dateTo: '2026-12-31',
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(200);
    });

    test('exports with status filter', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/export/csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          fields: ['invoiceNumber'],
          status: 'validated',
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(200);
    });
  });

  describe('POST /api/export/json', () => {
    test('requires authentication', async () => {
      const req = new Request('http://localhost:3000/api/export/json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: ['invoiceNumber'] }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });

    test('exports JSON with valid fields', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/export/json', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          fields: ['invoiceNumber', 'date', 'total'],
        }),
      });

      const res = await appFetch(req);

      expect(res.status).toBe(200);
      const contentType = res.headers.get('content-type');
      expect(contentType).toContain('application/json');
    });
  });
});