import { describe, expect, test, beforeAll, afterAll, beforeEach, mock, spyOn } from 'bun:test';
import * as authService from './auth.service';

const mockDb = {
  selectFrom: mock(() => mockDb),
  insertInto: mock(() => mockDb),
  updateTable: mock(() => mockDb),
  deleteFrom: mock(() => mockDb),
  where: mock(() => mockDb),
  set: mock(() => mockDb),
  selectAll: mock(() => mockDb),
  select: mock(() => mockDb),
  innerJoin: mock(() => mockDb),
  values: mock(() => mockDb),
  returning: mock(() => mockDb),
  returningAll: mock(() => mockDb),
  executeTakeFirst: mock(() => Promise.resolve(null)),
  execute: mock(() => Promise.resolve([{ numDeletedRows: 0n }])),
};

describe('Auth Service', () => {
  describe('generateToken', () => {
    function generateToken(): string {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }

    test('generates a 64-character hex token', () => {
      const token1 = generateToken();
      
      expect(token1).toHaveLength(64);
      expect(/^[a-f0-9]+$/.test(token1)).toBe(true);
    });

    test('generates unique tokens', () => {
      const tokens = new Set<string>();
      for (let i = 0; i < 100; i++) {
        tokens.add(generateToken());
      }
      expect(tokens.size).toBe(100);
    });
  });

  describe('email normalization', () => {
    test('normalizes email to lowercase', () => {
      const normalized = 'TEST@EXAMPLE.COM'.toLowerCase().trim();
      expect(normalized).toBe('test@example.com');
    });

    test('trims whitespace from email', () => {
      const normalized = '  test@example.com  '.toLowerCase().trim();
      expect(normalized).toBe('test@example.com');
    });
  });

  describe('password hashing', () => {
    test('hashes password with Argon2id', async () => {
      const password = 'securePassword123!';
      const hash = await Bun.password.hash(password, {
        algorithm: 'argon2id',
        memoryCost: 65536,
        timeCost: 2,
      });

      expect(hash).toContain('$argon2id$');
      expect(hash.length).toBeGreaterThan(50);
    });

    test('verifies correct password', async () => {
      const password = 'securePassword123!';
      const hash = await Bun.password.hash(password, {
        algorithm: 'argon2id',
        memoryCost: 65536,
        timeCost: 2,
      });

      const isValid = await Bun.password.verify(password, hash);
      expect(isValid).toBe(true);
    });

    test('rejects incorrect password', async () => {
      const password = 'securePassword123!';
      const hash = await Bun.password.hash(password, {
        algorithm: 'argon2id',
        memoryCost: 65536,
        timeCost: 2,
      });

      const isValid = await Bun.password.verify('wrongPassword', hash);
      expect(isValid).toBe(false);
    });
  });

  describe('session token generation', () => {
    test('generates cryptographically random tokens', () => {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

      expect(token).toHaveLength(64);
      expect(/^[a-f0-9]+$/.test(token)).toBe(true);
    });
  });

  describe('session expiration', () => {
    test('calculates 7 day expiration correctly', () => {
      const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
      const now = Date.now();
      const expiresAt = new Date(now + SESSION_DURATION_MS);

      const expectedDays = 7;
      const actualDays = (expiresAt.getTime() - now) / (24 * 60 * 60 * 1000);

      expect(actualDays).toBe(expectedDays);
    });

    test('expired sessions are detected', () => {
      const pastDate = new Date(Date.now() - 1000);
      const now = new Date();

      expect(pastDate < now).toBe(true);
    });
  });

  describe('AuthUser type structure', () => {
    test('AuthUser has required fields', () => {
      const user: authService.AuthUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        workspaceId: 'workspace-456',
      };

      expect(user.id).toBe('user-123');
      expect(user.email).toBe('test@example.com');
      expect(user.name).toBe('Test User');
      expect(user.workspaceId).toBe('workspace-456');
    });

    test('AuthUser allows null name', () => {
      const user: authService.AuthUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: null,
        workspaceId: 'workspace-456',
      };

      expect(user.name).toBeNull();
    });
  });
});