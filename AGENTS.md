# InvoLens - Agent Documentation

Quick reference for AI agents. For full technical specification, see [RESEARCH.md](./RESEARCH.md).

## Project Overview

AI-powered invoice management: PDF ingestion → structured extraction → RAG search/chat → CSV export.

## Tech Stack

| Component | Technology |
|-----------|------------|
| Runtime | Bun 1.3.x |
| Frontend | SvelteKit (Svelte 5 + Tailwind CSS v4) |
| Backend | Hono + TypeScript |
| Database | PostgreSQL 17 + pgvector |
| ORM | Kysely |
| PDF | unpdf + pdfjs-dist, pdf-to-img (vision) |
| AI | Vercel AI SDK 6.x |

## Project Structure

```
apps/api/src/
├── routes/           # API endpoints
├── services/         # Business logic (invoice.service.ts, rag.service.ts)
├── db/               # Kysely schema + migrations
└── lib/
    ├── ai/           # AI clients + extraction
    ├── pdf/          # PDF extraction + vision renderer
    └── storage/      # File storage

apps/web/src/
├── lib/
│   ├── api/          # API client
│   └── components/   # UI components
└── routes/           # Pages (dashboard, upload, invoices, chat, export)

packages/shared/      # Shared Zod schemas
tests/e2e/            # Playwright tests
```

## Quick Start

```bash
docker compose up -d db           # Start PostgreSQL
cd apps/api && bun run db:migrate # Run migrations
bun run dev                       # Start API (3000) + frontend (5173)
```

## Environment Variables

All in `apps/api/.env`:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/involens

# AI Providers
CHAT_BASE_URL=https://ai.nahcrof.com/v1
CHAT_API_KEY=<key>
CHAT_MODEL=kimi-k2.5

EMBEDDING_BASE_URL=https://api.tokenfactory.nebius.com/v1
EMBEDDING_API_KEY=<key>
EMBEDDING_MODEL=Qwen/Qwen3-Embedding-8B
EMBEDDING_DIMS=2000

RERANK_BASE_URL=https://api.novita.ai/openai/v1
RERANK_API_KEY=<key>
RERANK_MODEL=qwen/qwen3-reranker-8b

# Performance tuning (optional)
UPLOAD_CONCURRENCY_LIMIT=3        # Parallel upload processing
EXTRACTION_TIMEOUT_MS=60000       # AI extraction timeout
CHAT_TIMEOUT_MS=45000             # Chat response timeout
RETRIEVAL_TIMEOUT_MS=30000        # RAG retrieval timeout
```

Frontend: Set `PUBLIC_API_URL` in `apps/web/.env`.

## API Endpoints

```
POST   /api/upload              # Upload PDF(s)
GET    /api/invoices            # List invoices (paginated)
GET    /api/invoices/:id        # Get single invoice
PATCH  /api/invoices/:id        # Update invoice
DELETE /api/invoices/:id        # Archive (soft delete)
DELETE /api/invoices/:id?permanent=true  # Permanently delete
POST   /api/invoices/:id/reprocess  # Re-run AI extraction
POST   /api/invoices/:id/ai-edit    # AI-assisted field editing

POST   /api/chat                # Chat with RAG (optional invoiceId for single invoice)
GET    /api/chat/history        # Get chat history
DELETE /api/chat/history        # Clear history

POST   /api/export              # Generate CSV export
GET    /api/export/fields       # Get available export fields

GET    /api/health              # Health check
```

## Key Implementation Notes

### Backend
- **AI SDK 6.x required** - Version 4.x causes "Unsupported model version" errors
- **pgvector limit** - HNSW indexes limited to 2000 dimensions; embeddings auto-truncated
- **Extraction** - Uses `generateText` + JSON parsing (not structured outputs)
- **Reranker fallback** - RAG works without reranker if it times out
- **Database changes** - Create new migrations, don't modify existing ones
- **Zod schema** - `.nullable()` accepts null, `.optional()` accepts undefined - they differ
- **Parallel processing** - Upload uses `Promise.allSettled` with configurable concurrency
- **Single invoice chat** - Pass `invoiceId` to `/api/chat` to filter RAG to one invoice

### Frontend
- **Svelte 5 runes** - Uses `$state`, `$effect`, `$props` (not Svelte 4 stores)
- **Tailwind CSS v4** - Requires `@tailwindcss/vite` plugin in vite.config.ts before sveltekit()
- **Type narrowing** - Use `{@const}` in templates for TypeScript narrowing
- **Archive vs Delete** - `archiveInvoice()` for soft delete, `deleteInvoicePermanently()` for hard delete
- **Editable invoices** - Invoice detail page supports edit mode for all fields
- **AI-assisted editing** - Users can describe changes in natural language via AI Edit button
- **Invoice chat** - `InvoiceChat.svelte` component for chatting about a specific invoice
- **Chat persistence** - Chat history loads from API on mount via `getChatHistory()`

## Testing

```bash
bun run test:e2e      # Run Playwright tests (requires frontend on :5173)
bun run test:e2e:ui   # Run with Playwright UI
```

Sample invoices in `EXAMPLE-INVOICES/` for testing.
