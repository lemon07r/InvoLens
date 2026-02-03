import type { Generated, Insertable, Selectable, Updateable, ColumnType } from 'kysely';

// Suppliers table
export interface SuppliersTable {
  id: Generated<string>;
  workspace_id: string;
  name: string;
  normalized_name: string;
  metadata: ColumnType<Record<string, unknown> | null, string | null, string | null>;
  created_at: Generated<Date>;
}

export type Supplier = Selectable<SuppliersTable>;
export type NewSupplier = Insertable<SuppliersTable>;
export type SupplierUpdate = Updateable<SuppliersTable>;

// Documents table
export interface DocumentsTable {
  id: Generated<string>;
  workspace_id: string;
  filename: string;
  sha256: string;
  size_bytes: number;
  page_count: number | null;
  storage_path: string;
  created_at: Generated<Date>;
}

export type Document = Selectable<DocumentsTable>;
export type NewDocument = Insertable<DocumentsTable>;
export type DocumentUpdate = Updateable<DocumentsTable>;

// Invoices table
export interface InvoicesTable {
  id: Generated<string>;
  workspace_id: string;
  supplier_id: string | null;
  document_id: string;
  status: string;
  display_name: string | null;
  extracted_data: ColumnType<Record<string, unknown> | null, string | null, string | null>;
  confidence: number | null;
  summary: string | null;
  invoice_date: Date | null;
  due_date: Date | null;
  total_amount: ColumnType<number | null, string | number | null, string | number | null>;
  currency: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export type Invoice = Selectable<InvoicesTable>;
export type NewInvoice = Insertable<InvoicesTable>;
export type InvoiceUpdate = Updateable<InvoicesTable>;

// Invoice chunks table
export interface InvoiceChunksTable {
  id: Generated<string>;
  invoice_id: string;
  page: number | null;
  chunk_index: number;
  chunk_type: string;
  chunk_text: string;
  token_count: number | null;
  created_at: Generated<Date>;
}

export type InvoiceChunk = Selectable<InvoiceChunksTable>;
export type NewInvoiceChunk = Insertable<InvoiceChunksTable>;
export type InvoiceChunkUpdate = Updateable<InvoiceChunksTable>;

// Invoice embeddings table
export interface InvoiceEmbeddingsTable {
  id: Generated<string>;
  chunk_id: string;
  embedding_model: string;
  embedding: string; // pgvector stored as string
  created_at: Generated<Date>;
}

export type InvoiceEmbedding = Selectable<InvoiceEmbeddingsTable>;
export type NewInvoiceEmbedding = Insertable<InvoiceEmbeddingsTable>;
export type InvoiceEmbeddingUpdate = Updateable<InvoiceEmbeddingsTable>;

// Chat sessions table
export interface ChatSessionsTable {
  id: Generated<string>;
  workspace_id: string;
  title: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export type ChatSession = Selectable<ChatSessionsTable>;
export type NewChatSession = Insertable<ChatSessionsTable>;
export type ChatSessionUpdate = Updateable<ChatSessionsTable>;

// Chat history table
export interface ChatMessagesTable {
  id: Generated<string>;
  workspace_id: string;
  session_id: string | null;
  role: string;
  content: string;
  sources: ColumnType<Record<string, unknown>[] | null, string | null, string | null>;
  created_at: Generated<Date>;
}

export type ChatMessage = Selectable<ChatMessagesTable>;
export type NewChatMessage = Insertable<ChatMessagesTable>;
export type ChatMessageUpdate = Updateable<ChatMessagesTable>;

// Users table
export interface UsersTable {
  id: Generated<string>;
  email: string;
  password_hash: string;
  name: string | null;
  workspace_id: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export type User = Selectable<UsersTable>;
export type NewUser = Insertable<UsersTable>;
export type UserUpdate = Updateable<UsersTable>;

// Sessions table
export interface SessionsTable {
  id: Generated<string>;
  user_id: string;
  token: string;
  expires_at: Date;
  created_at: Generated<Date>;
}

export type Session = Selectable<SessionsTable>;
export type NewSession = Insertable<SessionsTable>;
export type SessionUpdate = Updateable<SessionsTable>;

// Database interface
export interface Database {
  suppliers: SuppliersTable;
  documents: DocumentsTable;
  invoices: InvoicesTable;
  invoice_chunks: InvoiceChunksTable;
  invoice_embeddings: InvoiceEmbeddingsTable;
  chat_sessions: ChatSessionsTable;
  chat_messages: ChatMessagesTable;
  users: UsersTable;
  sessions: SessionsTable;
}
