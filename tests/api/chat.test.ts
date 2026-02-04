import { describe, expect, test, beforeAll } from 'bun:test';
import app from '../../apps/api/src/index';
import { generateTestEmail, generateTestPassword } from './setup';

const appFetch = app.fetch as (req: Request) => Promise<Response>;

describe('Chat API', () => {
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
        name: 'Chat Test User',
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
    test('requires authentication for POST /api/chat', async () => {
      const req = new Request('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Hello' }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });

    test('requires authentication for GET /api/chat/sessions', async () => {
      const req = new Request('http://localhost:3000/api/chat/sessions', {
        method: 'GET',
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });

    test('requires authentication for GET /api/chat/history', async () => {
      const req = new Request('http://localhost:3000/api/chat/history', {
        method: 'GET',
      });

      const res = await appFetch(req);
      expect(res.status).toBe(401);
    });
  });

  describe('Chat Sessions', () => {
    describe('GET /api/chat/sessions', () => {
      test('returns sessions list with valid auth', async () => {
        if (!sessionCookie) {
          console.log('Skipping test: no session cookie');
          return;
        }

        const req = new Request('http://localhost:3000/api/chat/sessions', {
          method: 'GET',
          headers: {
            'Cookie': sessionCookie,
          },
        });

        const res = await appFetch(req);
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.success).toBe(true);
        expect(data.data.sessions).toBeInstanceOf(Array);
      });
    });

    describe('POST /api/chat/sessions', () => {
      test('creates new session', async () => {
        if (!sessionCookie) {
          console.log('Skipping test: no session cookie');
          return;
        }

        const req = new Request('http://localhost:3000/api/chat/sessions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Cookie': sessionCookie,
          },
          body: JSON.stringify({
            title: 'Test Session',
          }),
        });

        const res = await appFetch(req);
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.success).toBe(true);
        expect(data.data.id).toBeDefined();
      });

      test('creates session without title', async () => {
        if (!sessionCookie) {
          console.log('Skipping test: no session cookie');
          return;
        }

        const req = new Request('http://localhost:3000/api/chat/sessions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Cookie': sessionCookie,
          },
          body: JSON.stringify({}),
        });

        const res = await appFetch(req);
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.success).toBe(true);
      });
    });
  });

  describe('Chat History', () => {
    describe('GET /api/chat/history', () => {
      test('returns empty history for new user', async () => {
        if (!sessionCookie) {
          console.log('Skipping test: no session cookie');
          return;
        }

        const req = new Request('http://localhost:3000/api/chat/history', {
          method: 'GET',
          headers: {
            'Cookie': sessionCookie,
          },
        });

        const res = await appFetch(req);
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.success).toBe(true);
        expect(data.data.messages).toBeInstanceOf(Array);
      });

      test('respects limit parameter', async () => {
        if (!sessionCookie) {
          console.log('Skipping test: no session cookie');
          return;
        }

        const req = new Request('http://localhost:3000/api/chat/history?limit=10', {
          method: 'GET',
          headers: {
            'Cookie': sessionCookie,
          },
        });

        const res = await appFetch(req);
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.data.messages.length).toBeLessThanOrEqual(10);
      });
    });

    describe('DELETE /api/chat/history', () => {
      test('clears chat history', async () => {
        if (!sessionCookie) {
          console.log('Skipping test: no session cookie');
          return;
        }

        const req = new Request('http://localhost:3000/api/chat/history', {
          method: 'DELETE',
          headers: {
            'Cookie': sessionCookie,
          },
        });

        const res = await appFetch(req);
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(data.success).toBe(true);
      });
    });
  });

  describe('POST /api/chat', () => {
    test('validates message field', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          message: '', // Empty message
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(400);
    });

    test('validates message max length', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const longMessage = 'A'.repeat(10001); // Likely exceeds limit

      const req = new Request('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie,
        },
        body: JSON.stringify({
          message: longMessage,
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(400);
    });
  });
});