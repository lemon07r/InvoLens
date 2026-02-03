# InvoLens

AI-powered invoice management tool for ingesting invoices (PDF/email), extracting structured fields + line items, and enabling search/chat with citations.

## Features

- **PDF Upload & Processing** - Drag-and-drop upload with parallel AI-powered data extraction
- **Structured Extraction** - Invoice number, dates, supplier, line items, totals with validation
- **Editable Fields** - Manual editing of all invoice fields with save functionality
- **AI-Assisted Editing** - Describe changes in natural language and let AI suggest corrections
- **RAG Chat** - Natural language queries over invoices with source citations (global or per-invoice)
- **CSV Export** - Configurable field selection for accounting workflows
- **Math Reconciliation** - Automatic validation of totals vs line items

## Quick Start

### Prerequisites

- [Bun](https://bun.sh/) 1.3.x
- [Docker](https://www.docker.com/) (for PostgreSQL)

### Setup

```bash
# Install dependencies
bun install

# Start PostgreSQL with pgvector
docker compose up -d db

# Run database migrations
cd apps/api && bun run db:migrate

# Start both API and frontend
bun run dev
```

- **Frontend**: http://localhost:5173
- **API**: http://localhost:3000

### Test Upload

```bash
curl -X POST http://localhost:3000/api/upload \
  -F "files=@EXAMPLE-INVOICES/canradbeauty-sales-invoice-395086.pdf"
```

### Test Chat

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What is the total on the CanRad invoice?"}'
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/upload` | Upload PDF invoice(s) |
| GET | `/api/invoices` | List invoices (paginated) |
| GET | `/api/invoices/:id` | Get invoice details |
| PATCH | `/api/invoices/:id` | Update invoice |
| DELETE | `/api/invoices/:id` | Archive invoice (soft delete) |
| DELETE | `/api/invoices/:id?permanent=true` | Permanently delete invoice |
| POST | `/api/invoices/:id/reprocess` | Re-run AI extraction |
| POST | `/api/invoices/:id/ai-edit` | AI-assisted field editing |
| POST | `/api/chat` | Chat with RAG (optional `invoiceId` filter) |
| GET | `/api/chat/history` | Get chat history |
| POST | `/api/export` | Generate CSV export |
| GET | `/api/health` | Health check |

## Tech Stack

- **Runtime**: Bun
- **API**: Hono
- **Database**: PostgreSQL 17 + pgvector
- **ORM**: Kysely
- **PDF**: unpdf + pdfjs-dist
- **AI**: Vercel AI SDK 6.x
  - Chat/Extraction: Kimi K2.5 (via Nahcrof)
  - Embeddings: Qwen3-Embedding-8B (via Nebius)
  - Reranking: Qwen3-Reranker-8B (via Novita)

## Project Structure

```
involens/
├── apps/
│   ├── api/          # Hono backend
│   └── web/          # SvelteKit frontend (Svelte 5 + Tailwind CSS v4)
├── packages/
│   └── shared/       # Shared types/schemas
├── tests/
│   └── e2e/          # Playwright e2e tests
├── docs/             # Implementation guides
└── EXAMPLE-INVOICES/ # Sample invoices for testing
```

## Documentation

- [RESEARCH.md](./RESEARCH.md) - Full technical specification
- [AGENTS.md](./AGENTS.md) - Agent documentation for AI assistants
- [docs/TODO.md](./docs/TODO.md) - Remaining tasks and recent fixes
- [docs/PHASE3-EMAIL-IMPORT.md](./docs/PHASE3-EMAIL-IMPORT.md) - Email import guide (not yet implemented)

## Environment Variables

Copy `apps/api/.env` and configure:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/involens

# AI Providers (keys required)
CHAT_API_KEY=your-nahcrof-key
EMBEDDING_API_KEY=your-nebius-key
RERANK_API_KEY=your-novita-key
```

## License

Private
