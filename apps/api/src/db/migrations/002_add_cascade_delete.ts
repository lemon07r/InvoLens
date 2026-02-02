import { Kysely, sql } from 'kysely';

/**
 * Migration: Add ON DELETE CASCADE to invoice_embeddings.chunk_id foreign key
 * 
 * This ensures that when invoice_chunks are deleted, their associated embeddings
 * are automatically deleted, preventing foreign key violations during reprocessing.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // Drop the existing foreign key constraint
  await sql`
    ALTER TABLE invoice_embeddings 
    DROP CONSTRAINT IF EXISTS invoice_embeddings_chunk_id_fkey
  `.execute(db);

  // Add the foreign key with ON DELETE CASCADE
  await sql`
    ALTER TABLE invoice_embeddings 
    ADD CONSTRAINT invoice_embeddings_chunk_id_fkey 
    FOREIGN KEY (chunk_id) REFERENCES invoice_chunks(id) ON DELETE CASCADE
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Drop the cascade constraint
  await sql`
    ALTER TABLE invoice_embeddings 
    DROP CONSTRAINT IF EXISTS invoice_embeddings_chunk_id_fkey
  `.execute(db);

  // Restore the original constraint without CASCADE
  await sql`
    ALTER TABLE invoice_embeddings 
    ADD CONSTRAINT invoice_embeddings_chunk_id_fkey 
    FOREIGN KEY (chunk_id) REFERENCES invoice_chunks(id)
  `.execute(db);
}
