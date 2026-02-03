import { db } from '../db';
import type { User } from '../db/schema';

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
  workspaceId: string;
}

function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createUser(
  email: string,
  password: string,
  name?: string
): Promise<AuthUser> {
  const normalizedEmail = email.toLowerCase().trim();

  // Check if user already exists
  const existing = await db
    .selectFrom('users')
    .where('email', '=', normalizedEmail)
    .selectAll()
    .executeTakeFirst();

  if (existing) {
    throw new Error('User with this email already exists');
  }

  // Hash password using Bun's built-in password hashing (Argon2id)
  const passwordHash = await Bun.password.hash(password, {
    algorithm: 'argon2id',
    memoryCost: 65536,
    timeCost: 2,
  });

  // Create user - workspace_id will be set to user's own ID after insert
  const [user] = await db
    .insertInto('users')
    .values({
      email: normalizedEmail,
      password_hash: passwordHash,
      name: name || null,
      // Temporarily use a placeholder, will update to user's own ID
      workspace_id: '00000000-0000-0000-0000-000000000000',
    })
    .returningAll()
    .execute();

  // Update workspace_id to user's own ID for data isolation
  await db
    .updateTable('users')
    .set({ workspace_id: user.id })
    .where('id', '=', user.id)
    .execute();

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    workspaceId: user.id, // User's workspace is their own ID
  };
}

export async function verifyCredentials(
  email: string,
  password: string
): Promise<AuthUser | null> {
  const normalizedEmail = email.toLowerCase().trim();

  const user = await db
    .selectFrom('users')
    .where('email', '=', normalizedEmail)
    .selectAll()
    .executeTakeFirst();

  if (!user) {
    return null;
  }

  const isValid = await Bun.password.verify(password, user.password_hash);
  if (!isValid) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    workspaceId: user.workspace_id,
  };
}

export async function createSession(userId: string): Promise<string> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await db
    .insertInto('sessions')
    .values({
      user_id: userId,
      token,
      expires_at: expiresAt,
    })
    .execute();

  return token;
}

export async function validateSession(token: string): Promise<AuthUser | null> {
  const session = await db
    .selectFrom('sessions')
    .innerJoin('users', 'users.id', 'sessions.user_id')
    .where('sessions.token', '=', token)
    .where('sessions.expires_at', '>', new Date())
    .select([
      'users.id',
      'users.email',
      'users.name',
      'users.workspace_id',
    ])
    .executeTakeFirst();

  if (!session) {
    return null;
  }

  return {
    id: session.id,
    email: session.email,
    name: session.name,
    workspaceId: session.workspace_id,
  };
}

export async function invalidateSession(token: string): Promise<void> {
  await db
    .deleteFrom('sessions')
    .where('token', '=', token)
    .execute();
}

export async function invalidateAllUserSessions(userId: string): Promise<void> {
  await db
    .deleteFrom('sessions')
    .where('user_id', '=', userId)
    .execute();
}

export async function cleanupExpiredSessions(): Promise<number> {
  const result = await db
    .deleteFrom('sessions')
    .where('expires_at', '<', new Date())
    .executeTakeFirst();

  return Number(result.numDeletedRows);
}

export async function getUserById(userId: string): Promise<AuthUser | null> {
  const user = await db
    .selectFrom('users')
    .where('id', '=', userId)
    .selectAll()
    .executeTakeFirst();

  if (!user) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    workspaceId: user.workspace_id,
  };
}
