# InvoLens - Agent Documentation

This document provides essential information for AI agents working on the InvoLens project.

## Project Overview

InvoLens is an AI-powered invoice management tool for:
- Ingesting invoices (PDF/email)
- Extracting structured fields + line items
- Enabling search/chat with citations (RAG)
- CSV export for accounting workflows

## Tech Stack

| Component | Technology | Notes |
|-----------|------------|-------|
| Runtime | Bun 1.3.x | Primary runtime, Node.js fallback |
| Frontend | SvelteKit | Not yet implemented |
| Backend | Hono + TypeScript | API at `apps/api` |
| Database | PostgreSQL 17 + pgvector | Via Docker |
| ORM | Kysely | Type-safe SQL |
| PDF Extraction | unpdf + pdfjs-dist | ~8ms extraction |
| AI SDK | Vercel AI SDK 6.x | OpenAI-compatible providers |

## AI Providers (Tested & Working)

### Chat/Extraction - Kimi K2.5 via Nahcrof
```
Base URL: https://ai.nahcrof.com/v1
Model: kimi-k2.5
API Key: NAHCROF_API_KEY (in .env)
Latency: ~2000ms
```
**Note**: Canopywave provider (`https://inference.canopywave.io/v1`) returns "Unauthorized" - do not use.

### Embeddings - Qwen3-Embedding-8B via Nebius
```
Base URL: https://api.tokenfactory.nebius.com/v1
Model: Qwen/Qwen3-Embedding-8B
API Key: EMBEDDING_API_KEY (in .env)
Dimensions: 2000 (reduced from 4096 due to pgvector HNSW limit)
Latency: ~660ms
```

### Reranker - Qwen3-Reranker-8B via Novita
```
Base URL: https://api.novita.ai/openai/v1
Model: qwen/qwen3-reranker-8b
API Key: RERANKER_API_KEY (in .env)
Status: Rate limited/timeout issues - RAG has fallback
```

## Project Structure

```
involens/
├── apps/
│   ├── api/                    # Hono backend (IMPLEMENTED)
│   │   ├── src/
│   │   │   ├── routes/         # API endpoints
│   │   │   ├── services/       # Business logic
│   │   │   ├── db/             # Kysely schema + migrations
│   │   │   └── lib/
│   │   │       ├── ai/         # AI clients + extraction
│   │   │       ├── pdf/        # PDF extraction
│   │   │       └── storage/    # File storage
│   │   └── .env                # Environment variables
│   └── web/                    # SvelteKit frontend (NOT IMPLEMENTED)
├── packages/
│   └── shared/                 # Shared types/schemas (IMPLEMENTED)
├── services/
│   └── pdf-vision/             # Python vision service (IMPLEMENTED, optional)
├── docker-compose.yml          # PostgreSQL + pgvector
└── RESEARCH.md                 # Full technical specification
```

## Key Files

| File | Purpose |
|------|---------|
| `apps/api/src/index.ts` | Main API entry point |
| `apps/api/src/services/invoice.service.ts` | Invoice processing logic |
| `apps/api/src/services/rag.service.ts` | RAG/chat with citations |
| `apps/api/src/lib/ai/extraction.ts` | AI extraction with field normalization |
| `apps/api/src/lib/pdf/extractor.ts` | Two-tier PDF extraction |
| `packages/shared/src/schemas/invoice.ts` | Zod schemas + validation |
| `apps/api/src/db/migrations/001_initial.ts` | Database schema |

## API Endpoints (Implemented)

```
POST   /api/upload              # Upload PDF(s)
GET    /api/invoices            # List invoices (paginated)
GET    /api/invoices/:id        # Get single invoice
PATCH  /api/invoices/:id        # Update invoice
DELETE /api/invoices/:id        # Soft delete (archive)
POST   /api/invoices/:id/reprocess  # Re-run AI extraction

POST   /api/chat                # Chat with RAG
GET    /api/chat/history        # Get chat history
DELETE /api/chat/history        # Clear history

POST   /api/export              # Generate CSV export
GET    /api/export/fields       # Get available export fields

GET    /api/health              # Health check
GET    /api/health/ready        # Readiness probe
GET    /api/health/live         # Liveness probe
```

## Development Commands

```bash
# Start PostgreSQL
docker compose up -d db

# Run migrations
cd apps/api && bun run db:migrate

# Start API server
cd apps/api && bun run dev

# Test providers
cd apps/api && bun run src/test-providers.ts

# Test extraction
cd apps/api && bun run src/test-full-flow.ts
```

## Known Issues & Solutions

### 1. AI SDK Version
**Issue**: "Unsupported model version" error
**Solution**: Use AI SDK 6.x (`ai@^6.0.67`), not 4.x

### 2. pgvector Dimension Limit
**Issue**: HNSW/IVFFlat indexes limited to 2000 dimensions
**Solution**: Set `EMBEDDING_DIMS=2000` in .env. The embedding client truncates 4096-dim vectors to 2000 dims automatically (see `embedding-client.ts`). This is a valid approach as the first N dimensions of normalized embeddings retain most semantic information.

### 3. Kimi K2.5 Structured Outputs
**Issue**: Model doesn't support `responseFormat` for structured outputs
**Solution**: Use `generateText` + JSON parsing with field normalization (see `extraction.ts`)

### 4. Zod nullable vs optional
**Issue**: Schema uses `.nullable()` (accepts null) and `.optional()` (accepts undefined)
**Solution**: `removeNulls()` function preserves null for nullable fields, removes for optional

### 5. Reranker Rate Limiting
**Issue**: Novita reranker returns 429 or times out
**Solution**: RAG service has fallback to use vector search results without reranking. The reranker client has a 10s timeout with `AbortController` to fail fast.

### 6. RAG Timeouts
**Issue**: RAG retrieval or chat generation can hang
**Solution**: Configurable timeouts via `RETRIEVAL_TIMEOUT_MS` (default: 30000) and `CHAT_TIMEOUT_MS` (default: 60000) environment variables

## Implementation Status

### Phase 0 - Foundations ✅
- [x] Monorepo setup (turborepo)
- [x] PostgreSQL + pgvector (Docker)
- [x] Database migrations (Kysely)
- [x] File storage abstraction
- [ ] Authentication (better-auth) - NOT IMPLEMENTED

### Phase 1 - Ingestion + Extraction ✅
- [x] PDF upload endpoint
- [x] unpdf text extraction
- [x] AI structured extraction
- [x] Zod validation + math reconciliation
- [x] Chunking for RAG
- [ ] Vision fallback for scanned PDFs - PARTIAL (service exists, not integrated)

### Phase 2 - Search + Chat ✅
- [x] Embedding generation
- [x] pgvector retrieval
- [x] Reranking (with fallback)
- [x] Chat endpoint with citations
- [ ] Frontend chat UI - NOT IMPLEMENTED

### Phase 3 - Email Import ❌
- [ ] IMAP client
- [ ] Gmail integration
- [ ] Outlook integration

### Phase 4 - Frontend ❌
- [ ] SvelteKit setup
- [ ] Upload UI
- [ ] Invoice list/detail views
- [ ] Chat interface
- [ ] Export functionality

## Environment Variables

All in `apps/api/.env`:

```env
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/involens

# Chat (Kimi K2.5 via Nahcrof)
CHAT_BASE_URL=https://ai.nahcrof.com/v1
CHAT_API_KEY=<nahcrof_key>
CHAT_MODEL=kimi-k2.5

# Extraction (same as chat)
EXTRACTION_BASE_URL=https://ai.nahcrof.com/v1
EXTRACTION_API_KEY=<nahcrof_key>
EXTRACTION_MODEL=kimi-k2.5

# Embeddings (Qwen3 via Nebius)
EMBEDDING_BASE_URL=https://api.tokenfactory.nebius.com/v1
EMBEDDING_API_KEY=<nebius_key>
EMBEDDING_MODEL=Qwen/Qwen3-Embedding-8B
EMBEDDING_DIMS=2000

# Reranker (Qwen3 via Novita)
RERANK_BASE_URL=https://api.novita.ai/openai/v1
RERANK_API_KEY=<novita_key>
RERANK_MODEL=qwen/qwen3-reranker-8b

# Storage
STORAGE_TYPE=local
STORAGE_PATH=./uploads

# Timeouts (optional)
RETRIEVAL_TIMEOUT_MS=30000
CHAT_TIMEOUT_MS=60000
```

## Testing

Sample invoices available in `EXAMPLE-INVOICES/`:
- `beautysystems-invoice-reprints-2026-01-02-51p.pdf` (51 pages, bundle)
- `canradbeauty-sales-invoice-395086.pdf` (1 page)
- `conair-original-invoice-0042813143.pdf`
- `henkel-invoice-1122771278.pdf` (1 page)
- `modernbeauty-invoice-*.pdf` (2 files)

## Tips for Future Agents

1. **Always check RESEARCH.md** - Contains full technical specification
2. **Test AI providers first** - Run `test-providers.ts` before making changes
3. **Use the extraction helper** - `extractInvoiceWithAI()` handles field normalization
4. **Check Zod schema** - Nullable vs optional fields matter
5. **Database changes** - Create new migration, don't modify existing ones
6. **Docker required** - PostgreSQL runs in Docker, ensure daemon is running
7. **Reranker unreliable** - Novita reranker often times out; the fallback to vector search works well
8. **Check RAG logs** - Debug logging shows timing for each RAG step (embedding, search, rerank)
