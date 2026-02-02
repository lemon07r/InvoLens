import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  // Enable pgvector extension
  await sql`CREATE EXTENSION IF NOT EXISTS vector`.execute(db);

  // Suppliers table
  await db.schema
    .createTable('suppliers')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('normalized_name', 'text', (col) => col.notNull())
    .addColumn('metadata', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`NOW()`))
    .execute();

  // Documents table
  await db.schema
    .createTable('documents')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('filename', 'text', (col) => col.notNull())
    .addColumn('sha256', 'text', (col) => col.notNull())
    .addColumn('size_bytes', 'integer', (col) => col.notNull())
    .addColumn('page_count', 'integer')
    .addColumn('storage_path', 'text', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`NOW()`))
    .execute();

  // Invoices table
  await db.schema
    .createTable('invoices')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('supplier_id', 'uuid', (col) => col.references('suppliers.id'))
    .addColumn('document_id', 'uuid', (col) => col.notNull().references('documents.id'))
    .addColumn('status', 'text', (col) => col.notNull().defaultTo('uploaded'))
    .addColumn('extracted_data', 'jsonb')
    .addColumn('confidence', 'real')
    .addColumn('summary', 'text')
    .addColumn('invoice_date', 'date')
    .addColumn('due_date', 'date')
    .addColumn('total_amount', sql`NUMERIC(12,2)`)
    .addColumn('currency', sql`CHAR(3)`)
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`NOW()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.defaultTo(sql`NOW()`))
    .execute();

  // Invoice chunks table
  await db.schema
    .createTable('invoice_chunks')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('invoice_id', 'uuid', (col) => col.notNull().references('invoices.id'))
    .addColumn('page', 'integer')
    .addColumn('chunk_index', 'integer', (col) => col.notNull())
    .addColumn('chunk_type', 'text', (col) => col.notNull().defaultTo('page_text'))
    .addColumn('chunk_text', 'text', (col) => col.notNull())
    .addColumn('token_count', 'integer')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`NOW()`))
    .execute();

  // Invoice embeddings table
  await db.schema
    .createTable('invoice_embeddings')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('chunk_id', 'uuid', (col) => col.notNull().references('invoice_chunks.id'))
    .addColumn('embedding_model', 'text', (col) => col.notNull())
    // Using 2000 dims (pgvector index limit) - Qwen3 supports dimension reduction
    .addColumn('embedding', sql`vector(2000)`, (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`NOW()`))
    .execute();

  // Chat messages table
  await db.schema
    .createTable('chat_messages')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('role', 'text', (col) => col.notNull())
    .addColumn('content', 'text', (col) => col.notNull())
    .addColumn('sources', 'jsonb')
    .addColumn('created_at', 'timestamptz', (col) => col.defaultTo(sql`NOW()`))
    .execute();

  // Create indexes
  await sql`CREATE UNIQUE INDEX documents_workspace_sha256_uidx ON documents (workspace_id, sha256)`.execute(db);
  
  // Using HNSW index with 2000 dimensions (pgvector limit)
  await sql`CREATE INDEX invoice_embeddings_hnsw ON invoice_embeddings USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 128)`.execute(db);
  
  await sql`CREATE INDEX invoices_workspace_date_idx ON invoices (workspace_id, invoice_date)`.execute(db);
  await sql`CREATE INDEX invoices_workspace_status_idx ON invoices (workspace_id, status)`.execute(db);
  await sql`CREATE INDEX invoices_workspace_total_idx ON invoices (workspace_id, total_amount) WHERE total_amount IS NOT NULL`.execute(db);
  
  await sql`CREATE INDEX invoice_chunks_invoice_id_idx ON invoice_chunks (invoice_id)`.execute(db);
  await sql`CREATE INDEX suppliers_workspace_norm_idx ON suppliers (workspace_id, normalized_name)`.execute(db);
  
  await sql`CREATE INDEX chat_messages_workspace_idx ON chat_messages (workspace_id, created_at DESC)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropTable('chat_messages').ifExists().execute();
  await db.schema.dropTable('invoice_embeddings').ifExists().execute();
  await db.schema.dropTable('invoice_chunks').ifExists().execute();
  await db.schema.dropTable('invoices').ifExists().execute();
  await db.schema.dropTable('documents').ifExists().execute();
  await db.schema.dropTable('suppliers').ifExists().execute();
}
