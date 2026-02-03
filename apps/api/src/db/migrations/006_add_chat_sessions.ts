import { Kysely, sql } from 'kysely';

/**
 * Migration: Add Chat Sessions
 * 
 * Adds support for multiple chat sessions per user, allowing users to:
 * - Create new chat sessions
 * - Resume previous conversations
 * - View chat history organized by session
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // Create chat_sessions table
  await sql`
    CREATE TABLE chat_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      workspace_id UUID NOT NULL,
      title VARCHAR(255),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `.execute(db);

  // Add index for workspace_id
  await sql`
    CREATE INDEX idx_chat_sessions_workspace_id ON chat_sessions(workspace_id)
  `.execute(db);

  // Add index for updated_at (for sorting by recent activity)
  await sql`
    CREATE INDEX idx_chat_sessions_updated_at ON chat_sessions(updated_at DESC)
  `.execute(db);

  // Add session_id column to chat_messages (nullable for backward compatibility)
  await sql`
    ALTER TABLE chat_messages ADD COLUMN session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE
  `.execute(db);

  // Add index for session_id
  await sql`
    CREATE INDEX idx_chat_messages_session_id ON chat_messages(session_id)
  `.execute(db);

  // Migrate existing messages: create a session for each workspace that has messages
  // and assign all existing messages to that session
  await sql`
    WITH workspace_sessions AS (
      INSERT INTO chat_sessions (workspace_id, title, created_at, updated_at)
      SELECT DISTINCT 
        workspace_id, 
        'Previous Conversation',
        MIN(created_at),
        MAX(created_at)
      FROM chat_messages
      WHERE session_id IS NULL
      GROUP BY workspace_id
      RETURNING id, workspace_id
    )
    UPDATE chat_messages 
    SET session_id = workspace_sessions.id
    FROM workspace_sessions
    WHERE chat_messages.workspace_id = workspace_sessions.workspace_id
      AND chat_messages.session_id IS NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Remove session_id from chat_messages
  await sql`
    ALTER TABLE chat_messages DROP COLUMN IF EXISTS session_id
  `.execute(db);

  // Drop chat_sessions table
  await sql`
    DROP TABLE IF EXISTS chat_sessions
  `.execute(db);
}
