import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import app from '../../apps/api/src/index';
import { generateTestEmail, generateTestPassword } from './setup';

const appFetch = app.fetch as (req: Request) => Promise<Response>;

describe('Auth API', () => {
  const testEmail = generateTestEmail();
  const testPassword = generateTestPassword();
  let sessionCookie: string | null = null;

  describe('POST /api/auth/register', () => {
    test('registers a new user successfully', async () => {
      const req = new Request('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: testPassword,
          name: 'Test User',
        }),
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.user.email).toBe(testEmail);
      expect(data.data.user.name).toBe('Test User');
      expect(data.data.user.id).toBeDefined();
    });

    test('rejects duplicate email registration', async () => {
      const req = new Request('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: testPassword,
          name: 'Duplicate User',
        }),
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.error.code).toBe('USER_EXISTS');
    });

    test('rejects invalid email format', async () => {
      const req = new Request('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'invalid-email',
          password: testPassword,
          name: 'Test',
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(400);
    });

    test('rejects weak password', async () => {
      const req = new Request('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: generateTestEmail(),
          password: '123', // Too short
          name: 'Test',
        }),
      });

      const res = await appFetch(req);
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/auth/login', () => {
    test('logs in with valid credentials', async () => {
      const req = new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: testPassword,
        }),
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.user.email).toBe(testEmail);

      const cookie = res.headers.get('set-cookie');
      expect(cookie).toBeTruthy();
      sessionCookie = cookie;
    });

    test('rejects invalid password', async () => {
      const req = new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: 'wrongpassword',
        }),
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(401);
      expect(data.success).toBe(false);
      expect(data.error.code).toBe('INVALID_CREDENTIALS');
    });

    test('rejects non-existent user', async () => {
      const req = new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'nonexistent@example.com',
          password: 'anypassword',
        }),
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(401);
      expect(data.success).toBe(false);
    });
  });

  describe('GET /api/auth/me', () => {
    test('returns user info with valid session', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/auth/me', {
        method: 'GET',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.email).toBe(testEmail);
    });

    test('rejects request without session', async () => {
      const req = new Request('http://localhost:3000/api/auth/me', {
        method: 'GET',
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(401);
      expect(data.success).toBe(false);
    });
  });

  describe('POST /api/auth/logout', () => {
    test('logs out successfully', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/auth/logout', {
        method: 'POST',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.success).toBe(true);
    });

    test('logout clears session cookie', async () => {
      if (!sessionCookie) {
        console.log('Skipping test: no session cookie');
        return;
      }

      const req = new Request('http://localhost:3000/api/auth/logout', {
        method: 'POST',
        headers: {
          'Cookie': sessionCookie,
        },
      });

      const res = await appFetch(req);
      const cookie = res.headers.get('set-cookie');

      expect(cookie).toBeTruthy();
      expect(cookie?.includes('Max-Age=0') || cookie?.includes('Expires=')).toBe(true);
    });
  });
});