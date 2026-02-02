# InvoLens - Invoice Management Tool Technical Specification

---

## Executive Summary

InvoLens is an AI-powered invoice management tool for ingesting invoices (PDF/email), extracting structured fields + line items, and enabling search/chat with citations.

### Core Value Proposition

- **Unified invoice ingestion** (PDF + email attachments)
- **Structured extraction** (fields + line items) with validation and traceability
- **Search + chat** over invoices with citations
- **CSV export** for downstream accounting workflows

### Explicit Non-Goals (MVP)

- Full accounting system replacement (no GL/journal posting in MVP)
- Perfect table reconstruction from PDFs (opt for AI-structured extraction)
- Full email ingestion for every provider (start with IMAP + Gmail; add Outlook after)
- Human-in-the-loop approval workflows (post-MVP)

### Guiding Constraints

- **Correctness over cleverness**: always keep raw extracted text + citations for traceability.
- **Provider-agnostic AI**: no hard dependency on a single model vendor.
- **Low operational overhead**: single DB (Postgres) + optional microservice only where strictly necessary.
- **Security first**: invoices are sensitive; enforce encryption, least privilege, and auditability from day 1.
- **Graceful degradation**: system should remain functional (with reduced features) if AI services are unavailable.

---

## Tech Stack

### Runtime: Bun (Primary)

**Bun 1.3.x** is the preferred runtime for all TypeScript code.

**Fallback order**: Bun → Node.js (only when Bun doesn't work)

**Pragmatic note (risk management):**
- Keep the codebase **runtime-portable** (avoid Bun-only APIs in core libraries) so you can run CI or specific tooling under Node when necessary.
- Pin Bun version in CI and dev (`.tool-versions`/`mise`/`asdf`) to reduce “works on my machine” drift.

### Frontend: SvelteKit

Primary UI framework and app shell.

**Adapter recommendation (deployment-dependent):**
- If you plan to deploy on a Node server/container: `@sveltejs/adapter-node`
- If you plan to deploy to Vercel/Netlify: use the platform adapter
- Avoid switching adapters late—routing/auth/session behavior differs subtly across runtimes.

### Backend: Hono + TypeScript

API layer with request validation and type-safe DB access.

**Add-ons recommended for production:**
- `@hono/node-server` (if you need Node fallback)
- Request ID + structured logging middleware
- Rate limiting (per IP + per API key where applicable)
- Centralized error handling with safe error shapes (no leaking PII)

### Database: PostgreSQL + pgvector

- **PostgreSQL 17** with pgvector extension
- **Kysely** for type-safe SQL queries
- **postgres.js** as the driver

**Operational recommendations:**
- Use `NUMERIC(12,2)` for money (avoid `REAL`/float rounding).
- Prefer `DATE` for invoice dates/due dates unless you truly need timezone-aware timestamps.
- Enforce multi-tenant isolation with `workspace_id` + composite indexes and (optionally) RLS.

### PDF Extraction: Two-Tier Architecture

**Tier 1: unpdf (PRIMARY)** - For ALL text-based PDFs
- `unpdf` 1.4.x with `pdfjs-dist` 5.4.x
- ~8ms extraction time, MIT license
- In-process, serverless-ready
- No microservice needed

**Tier 2: Vision Fallback** - For scanned/image PDFs only
- Python service with pdfplumber for rendering to images
- Send images to vision-capable AI model

**Optional OCR enhancement (recommended when scans are frequent):**
- Add OCR as an intermediate step before vision LLM extraction.
  - Managed: AWS Textract / Google Document AI (best quality, higher cost)
  - Self-hosted: Tesseract (lowest cost, lower quality)
- Rationale: OCR reduces token cost and improves deterministic extraction for noisy scans.

**Key Finding**: Table extraction is unreliable across ALL tools. Send raw text to AI for structured extraction instead.

### AI Integration: Provider-Agnostic

Use an OpenAI-compatible client layer (Vercel AI SDK + OpenAI-compatible adapter) to keep model providers swappable.

**Initial Target Models (Recommended):**
- **Chat/Extraction**: Kimi K2.5 (OpenAI-compatible, excellent cost/quality ratio)
- **Embeddings**: Qwen3-Embedding-8B (4096 dims, self-hosted or via API)
- **Reranking**: Qwen3-Reranker-8B (self-hosted or via API)

Four separate configurable endpoints allow swapping any provider without code changes.

**AI correctness strategy (highly recommended):**
- Persist:
  - raw extracted text (per page)
  - the exact prompt + model + temperature + response JSON
  - validation issues + reconciliation results
- This enables reprocessing, audits, and model/provider upgrades without data loss.

### Email Integration: TypeScript (No Go Needed)

| Package | Version | Purpose |
|---------|---------|---------|
| imapflow | 1.2.8 | IMAP client (modern async/await) |
| postal-mime | 2.7.3 | Email parsing (zero deps, MIT-0) |
| @googleapis/gmail | 16.1.1 | Gmail API (1MB vs 199MB for full googleapis) |
| @microsoft/microsoft-graph-client | 3.0.7 | Outlook API |

**Implementation notes:**
- Prefer streaming/size limits for attachments; avoid loading full mailboxes into memory.
- If async-iterator quirks appear under Bun, fall back to a `search()` + `fetchOne()` loop.

**Memory Optimization Strategies:**
1. Process emails one at a time, not batch loading
2. Use `download()` with `maxBytes` limit for attachments
3. Stream large attachments directly to storage
4. Use postal-mime with ReadableStream for large emails
5. Disable imapflow's pino logger in production: `logger: false`

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                       Frontend (SvelteKit + Svelte 5)               │
│  Upload │ Invoice List │ Chat │ Export │ Dashboard                  │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        API Layer (Hono + Bun)                       │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │              Two-Tier PDF Extraction                         │   │
│  │  Tier 1: unpdf (~8ms, in-process) ──▶ Tier 2: Vision        │   │
│  │  ALL text-based PDFs                  (scanned PDFs only)   │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                                    │
          ┌─────────────────────────┼─────────────────────────┐
          ▼                         ▼                         ▼
┌──────────────────┐ ┌────────────────────────────┐ ┌──────────────────┐
│ Vision Renderer  │ │   AI Services (Provider-   │ │   PostgreSQL     │
│ (scanned only)   │ │      Agnostic)             │ │   + pgvector     │
│  Python +        │ │  Chat │ Extract │ Embed    │ │                  │
│  pdfplumber      │ │  Reranker                  │ │   Kysely ORM     │
└──────────────────┘ └────────────────────────────┘ └──────────────────┘

### Background Jobs (Recommended)

Some work should not run in the request/response path:
- PDF extraction (large files)
- Vision/OCR fallback
- Embedding generation + chunking
- Email fetching and attachment streaming

**Best fit with Postgres:**
- `graphile-worker` or `pg-boss` (simple, reliable, leverages Postgres)

This keeps ops simple (no Redis required for MVP) while still enabling retries and backoff.
```

---

## MVP Features

### 1. PDF Upload & Processing
- Drag-and-drop multiple file upload
- Progress indicators, file validation
- Two-tier extraction (unpdf → vision fallback)

**Upload constraints (recommended defaults):**
- Max file size: 25MB (configurable via `MAX_UPLOAD_SIZE_MB` env var)
- Allowed types: `application/pdf`
- Virus scanning hook (post-MVP) or at least MIME sniffing + PDF header check
- Rate limiting: 10 uploads/minute per user (prevent abuse)
- Validate PDF magic bytes (`%PDF-`) before processing

### 2. AI-Powered Data Extraction
- Invoice number, dates, supplier details
- Line items with quantity, unit price, total
- Subtotal, tax, total, currency
- Math reconciliation validation
- Confidence scoring per field

**Human review loop (MVP-lite):**
- Allow editing extracted fields before finalizing/export.
- Track corrections to improve prompts and detect systematic model errors.

### 3. CSV Export
- Configurable field selection
- Batch export for date ranges
- Column mapping customization

### 4. AI Summaries
- Per-invoice and batch summaries
- Key metrics extraction
- Anomaly highlighting

### 5. Conversational Interface (RAG)
- Natural language queries
- Vector search + reranking pipeline
- Citations to source invoices

**Guardrails:**
- “No-citation, no-claim” rule for invoice-specific numbers/dates/IDs.
- When context is insufficient, the assistant must say so.

### 6. Issue Detection
- Duplicate invoice detection
- Price variance alerts
- Missing information flags
- Spending trend analysis

---

## Data Flow

```
PDF Upload
     │
     ▼
Tier 1: unpdf (text extraction, ~8ms)
     │
     ├── Text extracted successfully ──▶ AI Extraction (Kimi K2.5)
     │                                          │
     │                                          ▼
     │                                   Zod Schema Validation
     │                                          │
     │                                          ▼
     │                                   Math Reconciliation
     │
     └── Scanned PDF detected ──▶ Tier 2: Vision
                                    │
                                    ▼
                              Render to images
                                    │
                                    ▼
                              Vision AI extraction
     │
     ▼
Storage (PostgreSQL + pgvector)
     │
     ├──▶ Embedding Generation (async)
     │         │
     │         ▼
     │    Available for Chat/Search (RAG + Reranking)
     │
     └──▶ Available for Export/Analytics

**Recommended storage model:**
- Store PDF binaries in object storage (S3-compatible) for scale; keep `storage_path` as a URL/key.
- Store extracted text in Postgres (for search/citations) and/or in object storage for large payloads.
```

---

## Database Schema

```sql
-- Enable pgvector
CREATE EXTENSION IF NOT EXISTS vector;

-- Core tables
CREATE TABLE suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  filename TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  size_bytes INT NOT NULL,
  page_count INT,
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Prevent duplicate storage of identical documents per workspace
CREATE UNIQUE INDEX documents_workspace_sha256_uidx ON documents (workspace_id, sha256);

CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  supplier_id UUID REFERENCES suppliers(id),
  document_id UUID NOT NULL REFERENCES documents(id),
  status TEXT NOT NULL DEFAULT 'uploaded',
  extracted_data JSONB,
  -- Avoid float rounding for confidence? REAL is OK, but NUMERIC is also acceptable.
  confidence REAL,
  summary TEXT,
  invoice_date DATE,
  due_date DATE,
  -- Denormalized monetary fields for efficient queries and reporting
  total_amount NUMERIC(12,2),
  currency CHAR(3),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE invoice_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id),
  page INT,
  chunk_index INT NOT NULL,
  chunk_type TEXT NOT NULL DEFAULT 'page_text', -- 'page_text', 'header', 'totals', 'line_items_group'
  chunk_text TEXT NOT NULL,
  token_count INT, -- Useful for context window management
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE invoice_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chunk_id UUID NOT NULL REFERENCES invoice_chunks(id),
  embedding_model TEXT NOT NULL,
  -- IMPORTANT: vector dimensions MUST match the configured embedding model.
  -- Qwen3-Embedding-8B uses 4096 dimensions
  -- If you may switch models/dims, consider a separate table per dimension or enforce a single standard.
  embedding vector(4096) NOT NULL, -- Qwen3-Embedding-8B dimensions
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX invoice_embeddings_hnsw ON invoice_embeddings 
  USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 128);
CREATE INDEX invoices_workspace_date_idx ON invoices (workspace_id, invoice_date);
CREATE INDEX invoices_workspace_status_idx ON invoices (workspace_id, status);
CREATE INDEX invoices_workspace_total_idx ON invoices (workspace_id, total_amount) WHERE total_amount IS NOT NULL;

-- Multi-tenant performance helpers
CREATE INDEX invoice_chunks_invoice_id_idx ON invoice_chunks (invoice_id);
CREATE INDEX suppliers_workspace_norm_idx ON suppliers (workspace_id, normalized_name);

-- Optional: prevent duplicate invoices per supplier when invoice number exists
-- (allow NULLs, so this won't block missing invoice numbers)
CREATE UNIQUE INDEX invoices_workspace_supplier_invoice_number_uidx
  ON invoices (workspace_id, supplier_id, (extracted_data->>'invoiceNumber'))
  WHERE (extracted_data->>'invoiceNumber') IS NOT NULL;
```

---

## Environment Variables

```env
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/involens

# Chat / Q&A (OpenAI-compatible endpoint)
# Options: OpenAI (api.openai.com), Anthropic (via proxy), Azure OpenAI, Kimi, etc.
CHAT_BASE_URL=https://api.moonshot.cn/v1
CHAT_API_KEY=your-key
CHAT_MODEL=kimi-k2.5

# Extraction (can be same as chat, or use a specialized model)
EXTRACTION_BASE_URL=https://api.moonshot.cn/v1
EXTRACTION_API_KEY=your-key
EXTRACTION_MODEL=kimi-k2.5

# Embeddings
# Qwen3-Embedding-8B (4096 dimensions)
EMBEDDING_BASE_URL=https://your-qwen3-endpoint/v1
EMBEDDING_API_KEY=your-key
EMBEDDING_MODEL=qwen3-embedding-8b
EMBEDDING_DIMS=4096

# Optional background jobs
# JOBS_ENABLED=true

# Optional PDF vision service
PDF_VISION_URL=http://localhost:3001

# Reranking
# Qwen3-Reranker-8B
RERANK_BASE_URL=https://your-qwen3-endpoint/v1
RERANK_API_KEY=your-key
RERANK_MODEL=qwen3-reranker-8b

# Storage
STORAGE_TYPE=local
STORAGE_PATH=./uploads

# Email Integration (IMAP - Generic)
IMAP_HOST=imap.example.com
IMAP_PORT=993
IMAP_SECURE=true
IMAP_USER=your-email@example.com
IMAP_PASS=your-app-password

# Email Integration (Gmail API)
GMAIL_CLIENT_ID=your-client-id.apps.googleusercontent.com
GMAIL_CLIENT_SECRET=your-client-secret
GMAIL_REFRESH_TOKEN=your-refresh-token

# Email Integration (Outlook/Microsoft Graph)
OUTLOOK_CLIENT_ID=your-azure-app-id
OUTLOOK_CLIENT_SECRET=your-azure-secret
OUTLOOK_TENANT_ID=your-tenant-id
```

---

## Folder Structure

```
involens/
├── apps/
│   ├── web/                    # SvelteKit frontend
│   │   ├── src/
│   │   │   ├── lib/
│   │   │   │   ├── components/
│   │   │   │   ├── stores/
│   │   │   │   └── api/
│   │   │   └── routes/
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   └── api/                    # Hono backend
│       ├── src/
│       │   ├── routes/
│       │   ├── services/
│       │   ├── db/
│       │   │   ├── migrations/
│       │   │   ├── schema.ts
│       │   │   └── index.ts
│       │   ├── jobs/           # Background job handlers
│       │   └── lib/
│       │       ├── ai/
│       │       │   ├── clients/
│       │       │   └── prompts.ts
│       │       ├── pdf/
│       │       ├── email/
│       │       │   ├── imap-client.ts
│       │       │   ├── gmail-client.ts
│       │       │   └── outlook-client.ts
│       │       └── storage/    # File storage abstraction
│       ├── Dockerfile
│       └── package.json
│
├── services/
│   └── pdf-vision/             # Python vision service (optional)
│       ├── main.py
│       ├── requirements.txt
│       └── Dockerfile
│
├── packages/
│   └── shared/                 # Shared types/schemas
│       └── src/
│           ├── types/
│           └── schemas/
│
├── tests/                      # E2E and integration tests
│   ├── fixtures/               # Sample invoices for testing
│   └── e2e/
│
├── docker-compose.yml
├── turbo.json                  # Turborepo config
└── package.json
```

---

## Key Implementation Notes

### PDF Extraction Strategy

1. **Always use unpdf first** - It achieves identical quality (12/12) to Python alternatives
2. **Table extraction is unreliable** - Don't try to extract tables programmatically; send raw text to AI
3. **Vision fallback only for scanned PDFs** - Check if text length < 50 chars

**Scanned detection improvement (recommended):**
- Use a small heuristic bundle:
  - `text.length`
  - fraction of whitespace vs letters
  - count of printable characters
  - presence of common invoice tokens
- Some PDFs contain very short but valid text; avoid false positives.

### RAG Pipeline

1. **Query understanding** - Extract filters (supplier, date range, invoice number)
2. **Vector search** - Top 50 candidates from pgvector
3. **Rerank** - Use configured reranker (Qwen3-Reranker-8B) to get top 8-12
4. **Answer with citations** - Require citations for any invoice-specific claims

**PII safety:**
- Avoid returning full addresses/bank details unless explicitly asked and permitted by role.
- Add server-side redaction helpers for logs and error payloads.

### Chunking Strategy

- `page_text` - Full page text for broad recall (max ~1500 tokens)
- `header` - Vendor/buyer blocks, identifiers (~200-400 tokens)
- `totals` - Subtotal, tax, total (keep small for precise citations, ~100-200 tokens)
- `line_items_group` - 10-20 rows per chunk with header repeated (~500-800 tokens)

**Overlap strategy**: Include 1-2 sentences of overlap between chunks for context continuity.

### Bundle PDF Handling

Detect invoice boundaries using:
- `Invoice #` / `INV-` patterns
- `Bill To` / `Ship To` / `Remit To` blocks
- Totals blocks resetting
- `PAGE: 1 OF` pattern

---

## API Endpoints

```
# Authentication (if using better-auth, these are auto-generated)
POST   /api/auth/signup         # Register new user
POST   /api/auth/signin         # Login
POST   /api/auth/signout        # Logout
GET    /api/auth/session        # Get current session

# Invoices
POST   /api/upload              # Upload PDF(s)
GET    /api/invoices            # List invoices (paginated, filterable)
GET    /api/invoices/:id        # Get single invoice with extracted data
PATCH  /api/invoices/:id        # Update invoice (edit extracted fields)
DELETE /api/invoices/:id        # Soft delete invoice
POST   /api/invoices/:id/reprocess  # Re-run AI extraction

# Chat / RAG
POST   /api/chat                # Send chat message (streaming SSE)
GET    /api/chat/history        # Get chat history (paginated)
DELETE /api/chat/history        # Clear chat history

# Export
POST   /api/export              # Generate CSV export (async job)
GET    /api/export/:id          # Download export file
GET    /api/export              # List recent exports

# Analytics
GET    /api/analytics/summary   # Summary statistics (totals, counts)
GET    /api/analytics/trends    # Spending trends (time series)
GET    /api/analytics/suppliers # Top suppliers by spend

# Email Integration
POST   /api/email/connect       # Connect email account (IMAP/Gmail/Outlook)
GET    /api/email/accounts      # List connected accounts
DELETE /api/email/accounts/:id  # Disconnect account
POST   /api/email/fetch         # Fetch invoices from email (async job)
GET    /api/email/status        # Get fetch job status

# Health & System
GET    /api/health              # Health check (DB, AI services)
GET    /api/health/ready        # Readiness probe for k8s
```

### Auth & Multi-Tenancy (Recommended)

This spec assumes `workspace_id` everywhere. Pick one approach early:

- **Simplest (MVP):** email/password + session cookies (server-side sessions in Postgres)
  - Recommended: `better-auth` (TypeScript-native, Hono adapter, built-in Kysely support)
  - Alternative: `lucia` (lightweight, database-agnostic)
- **SaaS-ready:** OAuth (Google/Microsoft) + magic links
  - `better-auth` supports OAuth providers out of the box
- **B2B-ready:** SSO/SAML (post-MVP)
  - Consider `@boxyhq/saml-jackson` for SAML support

Regardless of auth choice:
- enforce `workspace_id` on every query
- store `created_by` and `updated_by` for auditability

---

## Post-MVP Features

| Feature | Priority |
|---------|----------|
| Duplicate Detection | P1 |
| Payment Tracking | P1 |
| Dashboard Visualizations | P1 |
| Supplier Analytics | P2 |
| Budget Alerts | P2 |
| Multi-Currency | P2 |
| Audit Trail | P3 |
| Approval Workflows | P3 |
| Accounting Integration | P4 |
| Mobile-responsive UI | P2 |
| Webhook notifications | P3 |
| API rate limiting dashboard | P3 |
| Batch upload (ZIP files) | P2 |
| Invoice templates/rules | P3 |
| OCR confidence display | P2 |

---

## Security Considerations

### Data Protection
- **Encryption at rest**: Enable PostgreSQL TDE or use encrypted volumes
- **Encryption in transit**: TLS 1.3 for all connections (API, DB, AI services)
- **PII handling**: Invoice data contains sensitive info (addresses, bank details, tax IDs)
  - Implement field-level access controls
  - Redact PII in logs and error messages
  - Consider data retention policies (auto-delete after X years)

### Authentication & Authorization
- Use secure session management (HttpOnly, Secure, SameSite cookies)
- Implement CSRF protection for state-changing operations
- Rate limit authentication endpoints (prevent brute force)
- Consider 2FA for high-value workspaces (post-MVP)

### API Security
- Validate all inputs with Zod schemas
- Sanitize file uploads (check magic bytes, not just extension)
- Implement request size limits
- Use parameterized queries (Kysely handles this)
- Add security headers (CSP, X-Frame-Options, etc.)

### Audit Logging
- Log all data access and modifications
- Include: user_id, action, resource_id, timestamp, IP address
- Store audit logs separately from application data
- Retain for compliance requirements (typically 7 years for financial data)

---

## Testing Strategy

### Unit Tests
- PDF extraction quality assessment
- Zod schema validation
- Math reconciliation logic
- Chunking algorithms

### Integration Tests
- AI extraction with sample invoices (mock AI responses for CI)
- Database operations (use test containers)
- Email client connections (mock IMAP server)

### E2E Tests
- Upload → Extract → Review → Export flow
- Chat with citations
- Email import flow

### Test Data
- Maintain a corpus of sample invoices covering:
  - Different formats (itemized, summary, multi-page)
  - Different languages (EN, DE, FR, ES at minimum)
  - Edge cases (credits, partial payments, multiple tax rates)
  - Scanned/image PDFs for vision fallback testing

### Performance Benchmarks
- PDF extraction: < 100ms for text-based, < 5s for vision
- AI extraction: < 10s per invoice
- Vector search: < 200ms for 10k invoices
- Chat response: < 3s including retrieval
- Upload + full processing: < 15s end-to-end
- CSV export (1000 invoices): < 5s

---

## Delivery Plan (Recommended)

### Phase 0 — Foundations (1–2 days)
- Monorepo wiring (`turborepo` or `nx`), env management (`.env` + validation)
- Basic CI (GitHub Actions: lint, typecheck, test)
- Postgres + migrations (Kysely migrator)
- File storage abstraction (local + S3-compatible)
- Authentication setup (`better-auth`)

### Phase 1 — Ingestion + Extraction (3–7 days)
- Upload PDFs → store document
- `unpdf` extraction + quality scoring
- AI structured extraction + Zod validation + reconciliation
- Basic UI to review/edit extracted fields

### Phase 2 — Search + Chat (3–7 days)
- Chunking + embeddings (async jobs)
- pgvector retrieval + reranking
- Chat UI with citations

### Phase 3 — Email Import (3–7 days)
- IMAP ingestion + attachment streaming
- Gmail integration (OAuth)
- Deduplication by SHA256 + invoice number

### Phase 4 — Hardening (ongoing)
- Observability (Sentry + structured logs)
- Rate limiting + abuse protection
- Performance tuning + backfills
- Automated backup strategy for Postgres
- Load testing with realistic invoice volumes

---

## Implementation Reference

### AI Clients

#### Chat/Extraction Client

```typescript
// apps/api/src/lib/ai/clients/chat-client.ts
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateText, generateObject } from 'ai';
import { z } from 'zod';

interface ChatClientConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  headers?: Record<string, string>;
}

export function createChatClient(config: ChatClientConfig) {
  const provider = createOpenAICompatible({
    name: 'chat-provider',
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    headers: config.headers,
  });

  const model = provider.chatModel(config.model);

  return {
    async chat(messages: { role: 'user' | 'assistant' | 'system'; content: string }[]) {
      return generateText({ model, messages });
    },

    async extractStructured<T extends z.ZodType>(
      prompt: string,
      schema: T,
      systemPrompt?: string
    ): Promise<z.infer<T>> {
      const result = await generateObject({
        model,
        schema,
        prompt,
        system: systemPrompt,
      });
      return result.object;
    },
  };
}
```

#### Embedding Client

```typescript
// apps/api/src/lib/ai/clients/embedding-client.ts
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { embedMany, embed } from 'ai';

interface EmbeddingClientConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  dimensions?: number;
  headers?: Record<string, string>;
}

export function createEmbeddingClient(config: EmbeddingClientConfig) {
  const provider = createOpenAICompatible({
    name: 'embedding-provider',
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    headers: config.headers,
  });

  const model = provider.textEmbeddingModel(config.model, {
    dimensions: config.dimensions,
  });

  return {
    async embedText(text: string): Promise<number[]> {
      const result = await embed({ model, value: text });
      return result.embedding;
    },

    async embedMany(texts: string[]): Promise<number[][]> {
      const result = await embedMany({ model, values: texts });
      return result.embeddings;
    },
  };
}
```

#### Reranker Client

```typescript
// apps/api/src/lib/ai/clients/reranker-client.ts
interface RerankerClientConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  headers?: Record<string, string>;
}

interface RerankResult {
  index: number;
  relevanceScore: number;
  document: string;
}

export function createRerankerClient(config: RerankerClientConfig) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${config.apiKey}`,
    ...config.headers,
  };

  return {
    async rerank(
      query: string,
      documents: string[],
      topK?: number
    ): Promise<RerankResult[]> {
      const response = await fetch(`${config.baseURL}/rerank`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: config.model,
          query,
          documents,
          top_n: topK ?? documents.length,
          return_documents: true,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        // Don't expose internal error details to callers
        console.error(`Rerank failed: ${response.status} - ${error}`);
        throw new Error(`Reranking service unavailable (status: ${response.status})`);
      }

      const data = await response.json();
      return data.results.map((r: any) => ({
        index: r.index,
        relevanceScore: r.relevance_score ?? r.score,
        document: r.document ?? documents[r.index],
      }));
    },
  };
}
```

#### AI Service Factory

```typescript
// apps/api/src/lib/ai/index.ts
import { createChatClient } from './clients/chat-client';
import { createEmbeddingClient } from './clients/embedding-client';
import { createRerankerClient } from './clients/reranker-client';

export function createAIServices() {
  const chat = createChatClient({
    baseURL: process.env.CHAT_BASE_URL!,
    apiKey: process.env.CHAT_API_KEY!,
    model: process.env.CHAT_MODEL!,
    headers: JSON.parse(process.env.CHAT_HEADERS_JSON || '{}'),
  });

  const extraction = createChatClient({
    baseURL: process.env.EXTRACTION_BASE_URL!,
    apiKey: process.env.EXTRACTION_API_KEY!,
    model: process.env.EXTRACTION_MODEL!,
    headers: JSON.parse(process.env.EXTRACTION_HEADERS_JSON || '{}'),
  });

  const embedding = createEmbeddingClient({
    baseURL: process.env.EMBEDDING_BASE_URL!,
    apiKey: process.env.EMBEDDING_API_KEY!,
    model: process.env.EMBEDDING_MODEL!,
    dimensions: parseInt(process.env.EMBEDDING_DIMS || '4096'),
    headers: JSON.parse(process.env.EMBEDDING_HEADERS_JSON || '{}'),
  });

  const reranker = createRerankerClient({
    baseURL: process.env.RERANK_BASE_URL!,
    apiKey: process.env.RERANK_API_KEY!,
    model: process.env.RERANK_MODEL!,
    headers: JSON.parse(process.env.RERANK_HEADERS_JSON || '{}'),
  });

  return { chat, extraction, embedding, reranker };
}

export type AIServices = ReturnType<typeof createAIServices>;
```

### PDF Extraction

#### unpdf Extractor (Primary)

```typescript
// apps/api/src/lib/pdf/unpdf-extractor.ts
import { extractText, getDocumentProxy } from 'unpdf';

interface UnpdfResult {
  text: string;
  pagesText: string[];
  pageCount: number;
  quality: {
    isGood: boolean;
    confidence: number;
    issues: string[];
  };
}

export async function extractWithUnpdf(buffer: Buffer): Promise<UnpdfResult> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  
  const pagesText = Array.isArray(text) ? text : [text];
  const fullText = pagesText.join('\n\n');
  const quality = assessQuality(fullText);
  
  return {
    text: fullText,
    pagesText,
    pageCount: totalPages,
    quality,
  };
}

function assessQuality(text: string): UnpdfResult['quality'] {
  const issues: string[] = [];
  
  const hasMinLength = text.length >= 100;
  if (!hasMinLength) issues.push('text_too_short');
  
  const hasCurrency = /\d+[.,]\d{2}/.test(text);
  if (!hasCurrency) issues.push('no_currency_patterns');
  
  const hasDate = /\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/.test(text);
  if (!hasDate) issues.push('no_date_patterns');
  
  const hasKeywords = /invoice|total|amount|due|date|qty|quantity/i.test(text);
  if (!hasKeywords) issues.push('no_invoice_keywords');
  
  const confidence = [
    hasMinLength ? 0.30 : 0,
    hasCurrency ? 0.30 : 0,
    hasDate ? 0.20 : 0,
    hasKeywords ? 0.20 : 0,
  ].reduce((a, b) => a + b, 0);
  
  const isGood = hasMinLength && hasCurrency && (hasDate || hasKeywords);
  
  return { isGood, confidence, issues };
}
```

#### Two-Tier Extractor

```typescript
// apps/api/src/lib/pdf/extractor.ts
import { extractWithUnpdf } from './unpdf-extractor';

export async function extractPDF(buffer: Buffer) {
  // Tier 1: Extract with unpdf (PRIMARY for all text-based PDFs)
  const result = await extractWithUnpdf(buffer);
  
  // Check if this is a scanned/image PDF (no extractable text)
  const isScannedPDF = result.text.length < 50 || result.quality.issues.includes('text_too_short');
  
  if (!isScannedPDF) {
    return {
      ...result,
      tier: 1,
      method: 'unpdf',
    };
  }
  
  // Tier 2: Vision extraction for scanned PDFs
  // Render to images and send to vision-capable AI
  const images = await renderToImages(buffer);
  const visionResult = await extractWithVision(images);
  
  return {
    ...visionResult,
    tier: 2,
    method: 'vision',
    reason: 'scanned_pdf_detected',
  };
}

async function renderToImages(buffer: Buffer): Promise<string[]> {
  // Call Python vision service for rendering
  const response = await fetch(`${process.env.PDF_VISION_URL}/render`, {
    method: 'POST',
    body: buffer,
    headers: { 'Content-Type': 'application/pdf' },
  });
  const data = await response.json();
  return data.images; // base64 encoded PNGs
}

async function extractWithVision(images: string[]) {
  // Implementation depends on vision model
  // Send images to AI for extraction
  throw new Error('Vision extraction not implemented');
}
```

### Zod Schemas

```typescript
// packages/shared/src/schemas/invoice.ts
import { z } from 'zod';

export const lineItemSchema = z.object({
  description: z.string().describe('Description of the item or service'),
  quantity: z.number().nullable().describe('Quantity of items'),
  unitPrice: z.number().nullable().describe('Price per unit'),
  total: z.number().describe('Total for this line item'),
  category: z.string().optional().describe('Category'),
});

export const supplierSchema = z.object({
  name: z.string().describe('Supplier/vendor company name'),
  address: z.string().optional().describe('Full address'),
  email: z.string().email().optional().describe('Contact email'),
  phone: z.string().optional().describe('Contact phone'),
  taxId: z.string().optional().describe('Tax ID / VAT number'),
});

export const buyerSchema = z.object({
  name: z.string().optional().describe('Buyer/customer company name'),
  address: z.string().optional().describe('Billing address'),
  email: z.string().email().optional().describe('Contact email'),
  taxId: z.string().optional().describe('Buyer tax ID / VAT number'),
});

export const invoiceExtractionSchema = z.object({
  invoiceNumber: z.string().nullable().describe('Invoice number/ID'),
  purchaseOrderNumber: z.string().nullable().optional().describe('PO number if referenced'),
  date: z.string().nullable().describe('Invoice date (YYYY-MM-DD)'),
  dueDate: z.string().nullable().describe('Due date (YYYY-MM-DD)'),
  
  supplier: supplierSchema,
  buyer: buyerSchema.optional().describe('Buyer/customer details if present'),
  
  lineItems: z.array(lineItemSchema).describe('List of line items'),
  
  subtotal: z.number().nullable().describe('Subtotal before tax'),
  taxRate: z.number().optional().describe('Tax rate as decimal (0.20 for 20%)'),
  taxAmount: z.number().nullable().describe('Total tax amount'),
  discount: z.number().optional().describe('Discount amount (positive number)'),
  shippingAmount: z.number().optional().describe('Shipping/freight charges'),
  total: z.number().describe('Grand total'),
  amountDue: z.number().optional().describe('Amount due (if different from total, e.g., partial payment)'),
  
  currency: z.string().length(3).describe('ISO 4217 currency code'),
  paymentTerms: z.string().optional().describe('Payment terms (Net 30, etc.)'),
  paymentMethod: z.string().optional().describe('Accepted payment methods'),
  bankDetails: z.string().optional().describe('Bank account details for payment'),
  notes: z.string().optional().describe('Additional notes or comments'),
});

export type ExtractedInvoiceData = z.infer<typeof invoiceExtractionSchema>;

// Validation with math reconciliation
export function validateExtractedInvoice(data: ExtractedInvoiceData) {
  const issues: { field: string; issue: string; severity: 'error' | 'warning' }[] = [];
  
  // Math reconciliation
  const lineItemsTotal = data.lineItems.reduce((sum, item) => sum + (item.total || 0), 0);
  const calculatedTotal = 
    lineItemsTotal 
    + (data.taxAmount || 0) 
    - (data.discount || 0) 
    + (data.shippingAmount || 0);
  const tolerance = 0.02; // Allow 2 cents tolerance for rounding
  const mathReconciled = Math.abs(calculatedTotal - data.total) <= tolerance;
  
  if (!mathReconciled) {
    issues.push({
      field: 'total',
      issue: `Calculated (${calculatedTotal.toFixed(2)}) != extracted (${data.total.toFixed(2)})`,
      severity: 'warning',
    });
  }
  
  if (!data.invoiceNumber) {
    issues.push({ field: 'invoiceNumber', issue: 'Missing', severity: 'warning' });
  }
  if (!data.supplier.name) {
    issues.push({ field: 'supplier.name', issue: 'Missing', severity: 'error' });
  }
  
  return {
    isValid: !issues.some(i => i.severity === 'error'),
    mathReconciled,
    issues,
  };
}
```

### RAG Pipeline

```typescript
// apps/api/src/services/rag.service.ts
import { sql } from 'kysely';
import { db } from '../db';
import type { AIServices } from '../lib/ai';

interface RetrievalOptions {
  query: string;
  topK?: number;
  candidatePool?: number;
  filters?: {
    supplierId?: string;
    dateFrom?: Date;
    dateTo?: Date;
  };
}

export async function retrieveWithReranking(
  aiServices: AIServices,
  options: RetrievalOptions
) {
  const { query, topK = 8, candidatePool = 50, filters } = options;

  // Step 1: Generate query embedding
  const queryEmbedding = await aiServices.embedding.embedText(query);

  // Step 2: Vector search for candidates
  let q = db
    .selectFrom('invoice_chunks')
    .innerJoin('invoice_embeddings', 'invoice_embeddings.chunk_id', 'invoice_chunks.id')
    .innerJoin('invoices', 'invoices.id', 'invoice_chunks.invoice_id')
    .select([
      'invoice_chunks.id as chunkId',
      'invoice_chunks.invoice_id as invoiceId',
      'invoice_chunks.chunk_text as text',
      'invoice_chunks.page as page',
    ]);

  if (filters?.supplierId) q = q.where('invoices.supplier_id', '=', filters.supplierId);
  if (filters?.dateFrom) q = q.where('invoices.invoice_date', '>=', filters.dateFrom);
  if (filters?.dateTo) q = q.where('invoices.invoice_date', '<=', filters.dateTo);

  const candidates = await q
    .orderBy(sql`invoice_embeddings.embedding <=> ${JSON.stringify(queryEmbedding)}::vector`)
    .limit(candidatePool)
    .execute();

  if (candidates.length === 0) return [];

  // Step 3: Rerank with Qwen3-Reranker-8B
  const reranked = await aiServices.reranker.rerank(
    query,
    candidates.map(c => c.text),
    topK
  );

  // Step 4: Map back to full chunk data
  return reranked.map(r => ({
    ...candidates[r.index],
    relevanceScore: r.relevanceScore,
  }));
}

export async function chatWithInvoices(
  aiServices: AIServices,
  userMessage: string,
  history: { role: 'user' | 'assistant'; content: string }[]
) {
  const chunks = await retrieveWithReranking(aiServices, {
    query: userMessage,
    topK: 10,
    candidatePool: 50,
  });

  const context = chunks
    .map((c, i) => `[Source ${i + 1}] Invoice: ${c.invoiceId}, Page: ${c.page}\n${c.text}`)
    .join('\n\n---\n\n');

  const systemPrompt = `You are InvoLens AI. Answer based on the provided invoice context.
For any numeric, date, or ID claims, cite the source (e.g., [Source 1]).
If the context doesn't contain the answer, say so clearly.`;

  const result = await aiServices.chat.chat([
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: `Context:\n${context}\n\n---\n\nQuestion: ${userMessage}` },
  ]);

  return { response: result.text, sources: chunks };
}
```

### AI Prompts

```typescript
// apps/api/src/lib/ai/prompts.ts

export const EXTRACTION_SYSTEM_PROMPT = `You are an expert invoice data extraction system.

RULES:
1. Extract ONLY information explicitly present in the invoice
2. Use null for any field that cannot be determined
3. For amounts, extract exact numbers without currency symbols
4. Dates should be in YYYY-MM-DD format (convert from any format)
5. Be conservative - if uncertain, use null rather than guessing
6. For line items, preserve the original description text exactly
7. Currency should be ISO 4217 code (USD, EUR, GBP, etc.)
8. Tax ID formats vary by country - extract as-is without validation

COMMON EDGE CASES:
- Multiple tax rates: sum all taxes into taxAmount, note rates in metadata
- Discounts: extract as positive number (will be subtracted)
- Credits/refunds: use negative total
- Missing invoice number: use null, not "N/A" or similar

Return valid JSON matching the ExtractedInvoiceData schema.`;

export const CHAT_SYSTEM_PROMPT = `You are InvoLens AI, an assistant for invoice management.

CAPABILITIES:
- Answer questions about specific invoices
- Analyze spending trends and patterns
- Compare costs across time periods or suppliers
- Identify potential issues (duplicates, unusual charges)

GUIDELINES:
1. Base answers on actual invoice data provided
2. When citing invoices, include the invoice number
3. For calculations, show your work
4. If data is insufficient, say so clearly`;
```

### Python Vision Service (Optional)

```python
# services/pdf-vision/main.py
from fastapi import FastAPI, UploadFile, File
from fastapi.responses import JSONResponse
import pdfplumber
import base64
import io

app = FastAPI(title="InvoLens PDF Vision Service")

@app.get("/health")
async def health():
    return {"status": "healthy"}

@app.post("/render")
async def render_pages(file: UploadFile = File(...), dpi: int = 150):
    """Render PDF pages to images for vision model."""
    content = await file.read()
    images = []
    
    with pdfplumber.open(io.BytesIO(content)) as pdf:
        for page in pdf.pages:
            img = page.to_image(resolution=dpi)
            img_bytes = io.BytesIO()
            img.original.save(img_bytes, format="PNG")
            images.append(base64.b64encode(img_bytes.getvalue()).decode())
    
    return JSONResponse({
        "images": images,
        "page_count": len(images),
        "format": "png",
        "dpi": dpi
    })
```

```txt
# services/pdf-vision/requirements.txt
fastapi==0.128.0
uvicorn==0.40.0
pdfplumber==0.11.9
Pillow==11.1.0
python-multipart==0.0.20
```

```dockerfile
# services/pdf-vision/Dockerfile
FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y \
    libpango-1.0-0 \
    libpangocairo-1.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 3001

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "3001"]
```

### Docker Compose

```yaml
# docker-compose.yml
version: '3.8'

services:
  db:
    image: pgvector/pgvector:pg17
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: involens
    volumes:
      - pgdata:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 5s
      retries: 5

  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=postgresql://postgres:postgres@db:5432/involens
      - PDF_VISION_URL=http://pdf-vision:3001
    depends_on:
      db:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/api/health"]
      interval: 10s
      timeout: 5s
      retries: 3

  web:
    build:
      context: .
      dockerfile: apps/web/Dockerfile
    ports:
      - "5173:5173"
    environment:
      - PUBLIC_API_URL=http://api:3000
    depends_on:
      - api

  pdf-vision:
    build: ./services/pdf-vision
    ports:
      - "3001:3001"
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3001/health"]
      interval: 10s
      timeout: 5s
      retries: 3

volumes:
  pgdata:
```

### Package Dependencies

Keep dependencies minimal; prefer adding packages only when a concrete feature requires them.

Suggested core deps (names only):
- Frontend: `@sveltejs/kit`, `svelte`, `tailwindcss`, `bits-ui`, `lucide-svelte` (icons)
- Backend: `hono`, `@hono/zod-validator`, `kysely`, `postgres`, `zod`, `unpdf`, `pdfjs-dist`, `ai`, `@ai-sdk/openai-compatible`
- Auth: `better-auth` (recommended) or `lucia`
- Email: `imapflow`, `postal-mime`, `@googleapis/gmail`, `@microsoft/microsoft-graph-client`
- Jobs: `graphile-worker` (recommended) or `pg-boss`
- Observability: `@sentry/bun`, `pino` (structured logging)

### Email Integration (Bun-Optimized)

```typescript
// apps/api/src/lib/email/imap-client.ts
import { ImapFlow } from 'imapflow';
import PostalMime from 'postal-mime';

interface EmailConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: { user: string; pass: string };
}

interface EmailAttachment {
  filename: string;
  contentType: string;
  content: ArrayBuffer;
  size: number;
}

interface ParsedEmail {
  uid: number;
  messageId: string | undefined;
  from: string | undefined;
  subject: string | undefined;
  date: string | undefined;
  attachments: EmailAttachment[];
}

/**
 * Memory-efficient IMAP client optimized for Bun runtime.
 * Uses fetchOne() pattern to avoid async iterator edge cases.
 */
export class InvoiceEmailClient {
  private config: EmailConfig;
  private client: ImapFlow | null = null;

  constructor(config: EmailConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    this.client = new ImapFlow({
      ...this.config,
      logger: false, // Disable pino for lower memory usage
    });
    await this.client.connect();
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.logout();
      this.client = null;
    }
  }

  /**
   * Fetch invoice attachments from emails.
   * Uses search() + fetchOne() pattern for Bun compatibility.
   * Processes one email at a time for memory efficiency.
   */
  async fetchInvoiceEmails(options: {
    mailbox?: string;
    since?: Date;
    subject?: string;
    maxEmails?: number;
  }): Promise<ParsedEmail[]> {
    if (!this.client) throw new Error('Not connected');

    const { mailbox = 'INBOX', since, subject, maxEmails = 50 } = options;
    const results: ParsedEmail[] = [];

    const lock = await this.client.getMailboxLock(mailbox);
    try {
      // Build search criteria
      const searchCriteria: Record<string, unknown> = {};
      if (since) searchCriteria.since = since;
      if (subject) searchCriteria.subject = subject;

      // Search for matching UIDs
      const uids = await this.client.search(searchCriteria, { uid: true });
      if (!uids || uids.length === 0) return [];

      // Limit results
      const targetUids = uids.slice(-maxEmails);

      // Process one email at a time (memory efficient)
      for (const uid of targetUids) {
        const message = await this.client.fetchOne(
          uid.toString(),
          { uid: true, source: true },
          { uid: true }
        );

        if (message?.source) {
          const parsed = await this.parseEmail(message.source, uid);
          if (parsed.attachments.length > 0) {
            results.push(parsed);
          }
        }
      }
    } finally {
      lock.release();
    }

    return results;
  }

  /**
   * Parse email using postal-mime with security limits.
   */
  private async parseEmail(source: Buffer, uid: number): Promise<ParsedEmail> {
    const parser = new PostalMime();
    const email = await parser.parse(source, {
      maxNestingDepth: 50,      // Prevent deeply nested MIME attacks
      maxHeadersSize: 1048576,  // 1MB header limit
    });

    const attachments: EmailAttachment[] = [];
    for (const att of email.attachments || []) {
      // Filter for invoice-like attachments
      const isPdf = att.mimeType === 'application/pdf';
      const isInvoiceName = /invoice|factura|rechnung|bill/i.test(att.filename || '');
      
      if (isPdf || isInvoiceName) {
        attachments.push({
          filename: att.filename || 'attachment',
          contentType: att.mimeType,
          content: att.content,
          size: att.content.byteLength,
        });
      }
    }

    return {
      uid,
      messageId: email.messageId,
      from: email.from?.address,
      subject: email.subject,
      date: email.date,
      attachments,
    };
  }

  /**
   * Stream large attachment directly to storage (memory efficient).
   * Uses imapflow's download() with chunked transfer.
   */
  async streamAttachment(
    uid: number,
    part: string,
    onChunk: (chunk: Buffer) => Promise<void>,
    options?: { maxBytes?: number }
  ): Promise<void> {
    if (!this.client) throw new Error('Not connected');

    const download = await this.client.download(uid.toString(), part, {
      uid: true,
      chunkSize: 65536,  // 64KB chunks
      maxBytes: options?.maxBytes,
    });

    for await (const chunk of download.content) {
      await onChunk(chunk);
    }
  }
}
```

#### Gmail API Client (Simplified)

```typescript
// apps/api/src/lib/email/gmail-client.ts
import { gmail_v1, auth } from '@googleapis/gmail';

export class GmailInvoiceClient {
  private gmail: gmail_v1.Gmail;

  constructor(config: { clientId: string; clientSecret: string; refreshToken: string }) {
    const oauth2Client = new auth.OAuth2(config.clientId, config.clientSecret);
    oauth2Client.setCredentials({ refresh_token: config.refreshToken });
    this.gmail = new gmail_v1.Gmail({ auth: oauth2Client });
  }

  async fetchInvoiceEmails(query = 'has:attachment filename:pdf', maxResults = 20) {
    const listRes = await this.gmail.users.messages.list({ userId: 'me', q: query, maxResults });
    const results = [];

    for (const msg of listRes.data.messages || []) {
      const fullMsg = await this.gmail.users.messages.get({ userId: 'me', id: msg.id!, format: 'full' });
      const attachments = await this.extractAttachments(fullMsg.data);
      if (attachments.length > 0) {
        results.push({
          id: msg.id,
          subject: fullMsg.data.payload?.headers?.find(h => h.name === 'Subject')?.value,
          from: fullMsg.data.payload?.headers?.find(h => h.name === 'From')?.value,
          attachments,
        });
      }
    }
    return results;
  }

  private async extractAttachments(message: gmail_v1.Schema$Message) {
    const attachments = [];
    for (const part of message.payload?.parts || []) {
      if (part.filename && part.body?.attachmentId) {
        const att = await this.gmail.users.messages.attachments.get({
          userId: 'me', messageId: message.id!, id: part.body.attachmentId,
        });
        if (att.data.data) {
          attachments.push({
            filename: part.filename,
            mimeType: part.mimeType,
            content: Buffer.from(att.data.data, 'base64'),
          });
        }
      }
    }
    return attachments;
  }
}
```
