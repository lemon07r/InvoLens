import { Kysely, sql } from 'kysely';

/**
 * Migration: Workspace Isolation Fix
 * 
 * Problem: All users and data were using the same DEFAULT_WORKSPACE_ID 
 * ('00000000-0000-0000-0000-000000000000'), causing data to be shared between accounts.
 * 
 * Solution: Each user gets their own workspace_id (equal to their user id).
 * Existing orphaned data is assigned to the first user found (if any).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  const DEFAULT_WORKSPACE_ID = '00000000-0000-0000-0000-000000000000';

  // Step 1: Update existing users to have their own workspace (workspace_id = user.id)
  await sql`
    UPDATE users 
    SET workspace_id = id 
    WHERE workspace_id = ${DEFAULT_WORKSPACE_ID}
  `.execute(db);

  // Step 2: Find the first user to assign orphaned data to (if any exists)
  const firstUser = await sql<{ id: string }>`
    SELECT id FROM users ORDER BY created_at ASC LIMIT 1
  `.execute(db);

  if (firstUser.rows.length > 0) {
    const userId = firstUser.rows[0].id;

    // Step 3: Migrate orphaned data to the first user's workspace
    await sql`
      UPDATE invoices 
      SET workspace_id = ${userId} 
      WHERE workspace_id = ${DEFAULT_WORKSPACE_ID}
    `.execute(db);

    await sql`
      UPDATE documents 
      SET workspace_id = ${userId} 
      WHERE workspace_id = ${DEFAULT_WORKSPACE_ID}
    `.execute(db);

    await sql`
      UPDATE suppliers 
      SET workspace_id = ${userId} 
      WHERE workspace_id = ${DEFAULT_WORKSPACE_ID}
    `.execute(db);

    await sql`
      UPDATE chat_messages 
      SET workspace_id = ${userId} 
      WHERE workspace_id = ${DEFAULT_WORKSPACE_ID}
    `.execute(db);
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // This migration cannot be safely reversed as we don't know the original state.
  // Data isolation is the correct behavior, so reverting would break the system.
  console.warn('Migration 005_migrate_workspace_isolation cannot be reversed.');
}
