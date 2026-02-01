# InvoLens - Invoice Management Tool Research Document

> **Last Updated:** February 2026  
> **Project Status:** Research & Planning Phase

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Tech Stack Analysis](#tech-stack-analysis)
3. [MVP Feature Set & Architecture](#mvp-feature-set--architecture)
4. [Extended Features](#extended-features)
5. [Technical Implementation Plan](#technical-implementation-plan)
6. [AI Prompt Engineering](#ai-prompt-engineering)
7. [Appendix](#appendix)

---

## Executive Summary

InvoLens is an AI-powered invoice management tool designed to help businesses efficiently process, analyze, and manage invoices from various suppliers. The tool addresses the challenge of handling diverse PDF invoice formats by leveraging AI for intelligent data extraction, summarization, and conversational querying.

### Core Value Proposition

- **Unified Invoice Processing**: Handle invoices from any supplier regardless of format
- **AI-Powered Intelligence**: Extract data, detect issues, identify trends automatically
- **Conversational Interface**: Natural language queries about invoice data
- **Export Flexibility**: CSV export for integration with existing accounting systems

---

## Tech Stack Analysis

### Frontend: SvelteKit + Bun

#### Why SvelteKit?

| Aspect | SvelteKit Advantage |
|--------|---------------------|
| **Performance** | Compiles to vanilla JS with no virtual DOM overhead |
| **Bundle Size** | Significantly smaller bundles than React/Vue |
| **Developer Experience** | Less boilerplate, intuitive reactivity |
| **SSR/SSG** | Built-in server-side rendering and static generation |
| **File-based Routing** | Intuitive routing structure |
| **Latest Version** | SvelteKit 2.x with Svelte 5 (runes reactivity system) |

#### Why Bun over Node.js?

| Feature | Bun | Node.js |
|---------|-----|---------|
| **Speed** | 4x faster startup, 3x faster npm install | Baseline |
| **Built-in Bundler** | Yes (replaces webpack/vite for many cases) | No |
| **TypeScript** | Native support, no transpilation needed | Requires ts-node/tsx |
| **Package Manager** | Built-in, fastest available | npm/yarn/pnpm |
| **Test Runner** | Built-in with Jest compatibility | Requires Jest/Vitest |
| **SQLite** | Built-in driver | Requires better-sqlite3 |

**Recommended Frontend Stack:**
- **Runtime**: Bun 1.1.x
- **Framework**: SvelteKit 2.x with Svelte 5
- **Styling**: Tailwind CSS 4.x
- **UI Components**: shadcn-svelte (Radix-based components)
- **State Management**: Svelte 5 runes ($state, $derived, $effect)
- **File Upload**: svelte-dropzone or custom drag-and-drop

---

### Backend Language Comparison

#### Option 1: Rust

**Pros:**
- Exceptional performance and memory safety
- Excellent for CPU-intensive PDF processing
- Strong type system prevents runtime errors
- Growing ecosystem for web services (Axum, Actix)
- WebAssembly compilation for potential frontend PDF processing

**Cons:**
- Steeper learning curve
- Longer development time
- Smaller talent pool
- More verbose code

**Best Rust Frameworks (2026):**
- **Axum 0.8.x**: Tower-based, async, excellent ergonomics
- **PDF Libraries**: pdf-extract, lopdf, pdfium-render
- **AI Integration**: async-openai, ollama-rs

#### Option 2: Go

**Pros:**
- Fast compilation and execution
- Simple, readable syntax
- Excellent concurrency model (goroutines)
- Strong standard library
- Good for microservices

**Cons:**
- Less expressive type system (though generics now available)
- Error handling verbosity
- Fewer PDF processing libraries

**Best Go Frameworks (2026):**
- **Fiber v3.x** or **Echo v4.x**: Fast HTTP frameworks
- **PDF Libraries**: pdfcpu, unipdf (commercial)
- **AI Integration**: go-openai, langchaingo

#### Option 3: TypeScript (Bun Runtime)

**Pros:**
- Same language as frontend (full-stack TypeScript)
- Fastest development velocity
- Excellent AI/LLM library ecosystem
- Easy to find developers
- Bun provides near-native performance

**Cons:**
- Not as performant as Rust/Go for heavy computation
- Runtime type checking only (unless using strict mode)

**Best TypeScript Stack (2026):**
- **Runtime**: Bun 1.1.x
- **Framework**: Hono 4.x (ultrafast, works great with Bun)
- **PDF Libraries**: pdf-parse, pdf-lib, unpdf
- **AI Integration**: Vercel AI SDK 4.x, LangChain.js

#### **Recommendation: TypeScript with Bun + Hono**

For the MVP phase, TypeScript with Bun offers the best balance of:

1. **Development Speed**: Critical for MVP iteration
2. **Full-Stack Consistency**: Same language frontend and backend
3. **AI Ecosystem**: Best LLM integration libraries (Vercel AI SDK, LangChain)
4. **Performance**: Bun provides excellent performance for most use cases
5. **Future Flexibility**: Can offload heavy processing to Rust/Go microservices later

**Hybrid Approach for Scale:**
```
MVP: Full TypeScript (Bun + Hono)
     ↓
Scale: Add Rust microservice for PDF processing if needed
```

---

### AI/LLM Integration Options

#### PDF Parsing & Data Extraction

| Solution | Approach | Pros | Cons |
|----------|----------|------|------|
| **OpenAI GPT-4o** | Vision API for PDF images | Excellent accuracy, handles any format | Cost per page, requires API |
| **Claude 3.5 Sonnet** | Vision + long context | Great reasoning, 200K context | Cost, API dependency |
| **Google Gemini 2.0** | Multimodal processing | Good accuracy, competitive pricing | Newer, less battle-tested |
| **Mistral Large** | Open-weight option | Can self-host, good accuracy | Requires infrastructure |
| **Local LLMs (Ollama)** | Self-hosted (Llama 3.2, Qwen 2.5) | Privacy, no API costs | Lower accuracy, needs GPU |

#### Recommended AI Strategy

**Primary: OpenAI GPT-4o-mini for extraction**
- Cost-effective for structured data extraction
- Excellent at following JSON schemas
- Fast response times

**Secondary: GPT-4o for complex invoices**
- Fallback for low-confidence extractions
- Better at handling unusual formats

**Conversational: Claude 3.5 Sonnet or GPT-4o**
- Superior reasoning for Q&A
- Better at understanding context

**Local Option: Ollama with Llama 3.2 Vision**
- For privacy-conscious deployments
- Requires decent GPU (RTX 3080+ recommended)

#### AI SDK Comparison

| SDK | Features | Best For |
|-----|----------|----------|
| **Vercel AI SDK 4.x** | Streaming, tool calling, multiple providers | Production apps |
| **LangChain.js** | Chains, agents, RAG | Complex AI workflows |
| **OpenAI SDK** | Direct API access | Simple integrations |
| **Anthropic SDK** | Claude-specific features | Claude-focused apps |

**Recommendation**: Vercel AI SDK 4.x for unified provider interface with streaming support.

---

### Database Choices

#### Primary Database: PostgreSQL

**Why PostgreSQL?**
- Robust JSONB support for flexible invoice schemas
- Full-text search capabilities
- Excellent with structured financial data
- pgvector extension for embeddings
- Mature, battle-tested

**Recommended Setup:**
- **Local Dev**: PostgreSQL 17 via Docker
- **Production**: Supabase, Neon, or Railway
- **ORM**: Drizzle ORM (type-safe, lightweight)

#### Vector Database for Embeddings

| Option | Pros | Cons |
|--------|------|------|
| **pgvector** | Same DB, simple setup | Limited scale |
| **Pinecone** | Managed, fast, scalable | Cost, vendor lock-in |
| **Qdrant** | Open-source, self-hostable | Operational overhead |
| **ChromaDB** | Simple, good for prototyping | Not production-ready |
| **Turbopuffer** | Fast, cost-effective | Newer service |

**Recommendation**: Start with pgvector (simplicity), migrate to Qdrant/Pinecone if scale demands.

#### Database Schema Considerations

```sql
-- Core tables needed
- invoices (id, supplier_id, raw_data, extracted_data, status, created_at)
- suppliers (id, name, normalized_name, metadata)
- line_items (id, invoice_id, description, quantity, unit_price, total)
- invoice_embeddings (id, invoice_id, embedding, chunk_text)
- extraction_logs (id, invoice_id, confidence, model_used, raw_response)
```

---

## MVP Feature Set & Architecture

### MVP Features (Priority Order)

#### 1. Drag-and-Drop PDF Upload
- Multiple file upload support
- Progress indicators
- File validation (PDF only, size limits)
- Preview thumbnails

#### 2. AI-Powered Invoice Data Extraction
- Automatic field detection:
  - Invoice number
  - Date (invoice date, due date)
  - Supplier name and details
  - Line items (description, quantity, unit price, total)
  - Subtotal, tax, total
  - Currency
  - Payment terms
- Confidence scoring per field
- Manual correction interface

#### 3. CSV Export
- Configurable field selection
- Multiple export formats (detailed, summary)
- Batch export for date ranges
- Column mapping customization

#### 4. AI Summaries
- Per-invoice summary
- Batch summary (weekly/monthly)
- Key metrics extraction
- Anomaly highlighting

#### 5. Conversational Interface
- Natural language queries
- Context-aware responses
- Query examples:
  - "What did I spend on office supplies last month?"
  - "Show me all invoices from Supplier X"
  - "Which invoices are overdue?"
  - "Compare spending this quarter vs last"

#### 6. Automated Issue/Trend Detection
- Duplicate invoice detection
- Price variance alerts
- Missing information flags
- Spending trend analysis
- Unusual charge detection

### MVP Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Frontend (SvelteKit)                     │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │  Upload  │ │ Invoice  │ │   Chat   │ │  Export  │           │
│  │  Zone    │ │  List    │ │Interface │ │  Panel   │           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API Layer (Hono + Bun)                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐           │
│  │  Upload  │ │ Invoice  │ │    AI    │ │  Export  │           │
│  │  Routes  │ │  Routes  │ │  Routes  │ │  Routes  │           │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘           │
└─────────────────────────────────────────────────────────────────┘
                              │
          ┌───────────────────┼───────────────────┐
          ▼                   ▼                   ▼
┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐
│   PDF Service    │ │   AI Service     │ │   Data Service   │
│  ┌────────────┐  │ │  ┌────────────┐  │ │  ┌────────────┐  │
│  │ pdf-parse  │  │ │  │ Vercel AI  │  │ │  │ Drizzle    │  │
│  │ pdf-lib    │  │ │  │    SDK     │  │ │  │   ORM      │  │
│  │ sharp      │  │ │  └────────────┘  │ │  └────────────┘  │
│  └────────────┘  │ │  ┌────────────┐  │ │  ┌────────────┐  │
│                  │ │  │  OpenAI/   │  │ │  │ PostgreSQL │  │
│                  │ │  │  Claude    │  │ │  │ + pgvector │  │
│                  │ │  └────────────┘  │ │  └────────────┘  │
└──────────────────┘ └──────────────────┘ └──────────────────┘
```

### Data Flow

```
PDF Upload → PDF Processing → AI Extraction → Validation → Storage
                                   │
                                   ▼
                            Embedding Generation
                                   │
                                   ▼
                            Vector Storage (pgvector)
                                   │
                                   ▼
                            Available for Chat/Search
```

---

## Extended Features

### Phase 2 Features (Post-MVP)

#### 1. Duplicate Invoice Detection
- Hash-based exact duplicate detection
- Fuzzy matching for near-duplicates
- Visual diff comparison
- Merge/resolve interface

#### 2. Payment Tracking & Reminders
- Payment status tracking (pending, paid, overdue)
- Due date reminders (email/in-app)
- Payment history
- Cash flow forecasting

#### 3. Supplier Analytics & Spending Trends
- Supplier spending breakdown
- Category-based analysis
- Year-over-year comparisons
- Seasonal pattern detection
- Supplier reliability scoring

#### 4. Budget Alerts
- Set budget limits by category/supplier
- Real-time threshold notifications
- Budget vs actual reporting
- Forecasting based on trends

#### 5. Multi-Currency Support
- Automatic currency detection
- Historical exchange rate conversion
- Base currency normalization
- Currency-aware reporting

#### 6. OCR Confidence Scoring
- Per-field confidence display
- Low-confidence highlighting
- Automatic flagging for review
- Learning from corrections

#### 7. Batch Processing
- Queue-based processing for large uploads
- Background processing with status updates
- Priority queue for urgent invoices
- Retry logic for failed extractions

#### 8. Dashboard Visualizations
- Spending over time charts
- Supplier distribution pie charts
- Category breakdown
- Trend indicators
- Customizable widgets

#### 9. Audit Trail
- Complete action history
- User attribution
- Change tracking
- Export for compliance

#### 10. Email Integration (Future)
- Gmail/Outlook OAuth integration
- Automatic invoice detection
- Attachment extraction
- Sender-based supplier mapping

### Feature Priority Matrix

| Feature | Impact | Effort | Priority |
|---------|--------|--------|----------|
| Duplicate Detection | High | Low | P1 |
| Payment Tracking | High | Medium | P1 |
| Dashboard Visualizations | High | Medium | P1 |
| Supplier Analytics | Medium | Medium | P2 |
| Budget Alerts | Medium | Low | P2 |
| Multi-Currency | Medium | Medium | P2 |
| Batch Processing | Medium | Medium | P2 |
| OCR Confidence | Low | Low | P3 |
| Audit Trail | Medium | Low | P3 |
| Email Integration | High | High | P4 |

---

## Technical Implementation Plan

### Recommended Folder Structure

```
involens/
├── apps/
│   ├── web/                          # SvelteKit frontend
│   │   ├── src/
│   │   │   ├── lib/
│   │   │   │   ├── components/
│   │   │   │   │   ├── ui/           # shadcn-svelte components
│   │   │   │   │   ├── invoice/      # Invoice-specific components
│   │   │   │   │   ├── chat/         # Chat interface components
│   │   │   │   │   └── upload/       # Upload components
│   │   │   │   ├── stores/           # Svelte stores
│   │   │   │   ├── utils/            # Utility functions
│   │   │   │   └── api/              # API client functions
│   │   │   ├── routes/
│   │   │   │   ├── +layout.svelte
│   │   │   │   ├── +page.svelte      # Dashboard
│   │   │   │   ├── invoices/
│   │   │   │   │   ├── +page.svelte  # Invoice list
│   │   │   │   │   └── [id]/
│   │   │   │   │       └── +page.svelte  # Invoice detail
│   │   │   │   ├── upload/
│   │   │   │   │   └── +page.svelte  # Upload interface
│   │   │   │   ├── chat/
│   │   │   │   │   └── +page.svelte  # Chat interface
│   │   │   │   └── export/
│   │   │   │       └── +page.svelte  # Export interface
│   │   │   └── app.html
│   │   ├── static/
│   │   ├── svelte.config.js
│   │   ├── tailwind.config.js
│   │   └── package.json
│   │
│   └── api/                          # Hono backend
│       ├── src/
│       │   ├── routes/
│       │   │   ├── invoices.ts
│       │   │   ├── upload.ts
│       │   │   ├── chat.ts
│       │   │   └── export.ts
│       │   ├── services/
│       │   │   ├── pdf.service.ts
│       │   │   ├── ai.service.ts
│       │   │   ├── extraction.service.ts
│       │   │   └── export.service.ts
│       │   ├── db/
│       │   │   ├── schema.ts         # Drizzle schema
│       │   │   ├── migrations/
│       │   │   └── index.ts
│       │   ├── lib/
│       │   │   ├── ai/
│       │   │   │   ├── prompts.ts
│       │   │   │   └── providers.ts
│       │   │   └── utils/
│       │   ├── types/
│       │   │   └── invoice.ts
│       │   └── index.ts              # Entry point
│       ├── package.json
│       └── tsconfig.json
│
├── packages/
│   └── shared/                       # Shared types and utilities
│       ├── src/
│       │   ├── types/
│       │   └── utils/
│       └── package.json
│
├── docker/
│   ├── docker-compose.yml
│   └── Dockerfile
│
├── .env.example
├── package.json                      # Workspace root
├── bun.lockb
└── README.md
```

### Key Dependencies & Versions

#### Frontend (apps/web/package.json)

```json
{
  "dependencies": {
    "@sveltejs/kit": "^2.15.0",
    "svelte": "^5.16.0",
    "bits-ui": "^1.0.0",
    "tailwind-variants": "^0.3.0",
    "clsx": "^2.1.0",
    "tailwind-merge": "^2.6.0",
    "lucide-svelte": "^0.469.0",
    "mode-watcher": "^0.5.0"
  },
  "devDependencies": {
    "@sveltejs/adapter-auto": "^3.3.0",
    "@sveltejs/vite-plugin-svelte": "^4.0.0",
    "tailwindcss": "^4.0.0",
    "@tailwindcss/vite": "^4.0.0",
    "typescript": "^5.7.0",
    "vite": "^6.0.0"
  }
}
```

#### Backend (apps/api/package.json)

```json
{
  "dependencies": {
    "hono": "^4.6.0",
    "@hono/zod-validator": "^0.4.0",
    "drizzle-orm": "^0.38.0",
    "postgres": "^3.4.0",
    "ai": "^4.0.0",
    "@ai-sdk/openai": "^1.0.0",
    "@ai-sdk/anthropic": "^1.0.0",
    "zod": "^3.24.0",
    "pdf-parse": "^1.1.1",
    "sharp": "^0.33.0",
    "nanoid": "^5.0.0",
    "date-fns": "^4.1.0"
  },
  "devDependencies": {
    "drizzle-kit": "^0.30.0",
    "@types/bun": "^1.1.0",
    "typescript": "^5.7.0"
  }
}
```

### API Design Outline

#### REST Endpoints

```
POST   /api/upload              # Upload PDF(s)
GET    /api/invoices            # List invoices (paginated, filterable)
GET    /api/invoices/:id        # Get single invoice
PATCH  /api/invoices/:id        # Update invoice (manual corrections)
DELETE /api/invoices/:id        # Delete invoice

POST   /api/chat                # Send chat message (streaming)
GET    /api/chat/history        # Get chat history

POST   /api/export              # Generate CSV export
GET    /api/export/:id          # Download export file

GET    /api/analytics/summary   # Get summary statistics
GET    /api/analytics/trends    # Get spending trends

GET    /api/suppliers           # List suppliers
GET    /api/suppliers/:id       # Get supplier details
```

#### Request/Response Examples

**Upload Invoice:**
```typescript
// POST /api/upload
// Content-Type: multipart/form-data

// Response
{
  "id": "inv_abc123",
  "status": "processing",
  "filename": "invoice-001.pdf",
  "uploadedAt": "2026-02-01T14:30:00Z"
}
```

**Get Invoice:**
```typescript
// GET /api/invoices/inv_abc123

{
  "id": "inv_abc123",
  "status": "extracted",
  "filename": "invoice-001.pdf",
  "extractedData": {
    "invoiceNumber": "INV-2026-001",
    "date": "2026-01-15",
    "dueDate": "2026-02-15",
    "supplier": {
      "name": "Acme Corp",
      "address": "123 Main St"
    },
    "lineItems": [
      {
        "description": "Widget A",
        "quantity": 10,
        "unitPrice": 25.00,
        "total": 250.00
      }
    ],
    "subtotal": 250.00,
    "tax": 25.00,
    "total": 275.00,
    "currency": "USD"
  },
  "confidence": {
    "overall": 0.95,
    "fields": {
      "invoiceNumber": 0.99,
      "total": 0.98,
      "lineItems": 0.92
    }
  },
  "summary": "Invoice from Acme Corp for 10 Widget A units, totaling $275.00 USD, due Feb 15, 2026.",
  "createdAt": "2026-02-01T14:30:00Z"
}
```

**Chat Message:**
```typescript
// POST /api/chat
{
  "message": "What did I spend on Acme Corp last month?",
  "conversationId": "conv_xyz789"
}

// Response (streaming)
{
  "response": "Based on your invoices, you spent $1,250.00 on Acme Corp in January 2026. This includes:\n- Invoice INV-2026-001: $275.00\n- Invoice INV-2026-008: $975.00\n\nThis is 15% higher than December 2025.",
  "sources": ["inv_abc123", "inv_def456"]
}
```

### Data Models

#### Drizzle Schema (apps/api/src/db/schema.ts)

```typescript
import { pgTable, text, timestamp, jsonb, real, uuid, integer, boolean, pgEnum } from 'drizzle-orm/pg-core';
import { vector } from 'drizzle-orm/pg-core'; // pgvector extension

export const invoiceStatusEnum = pgEnum('invoice_status', [
  'uploaded',
  'processing', 
  'extracted',
  'failed',
  'needs_review'
]);

export const paymentStatusEnum = pgEnum('payment_status', [
  'pending',
  'paid',
  'overdue',
  'cancelled'
]);

export const suppliers = pgTable('suppliers', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  normalizedName: text('normalized_name').notNull(),
  email: text('email'),
  phone: text('phone'),
  address: jsonb('address'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const invoices = pgTable('invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  supplierId: uuid('supplier_id').references(() => suppliers.id),
  
  // File info
  filename: text('filename').notNull(),
  fileHash: text('file_hash').notNull(),
  fileSize: integer('file_size').notNull(),
  storagePath: text('storage_path').notNull(),
  
  // Status
  status: invoiceStatusEnum('status').default('uploaded').notNull(),
  paymentStatus: paymentStatusEnum('payment_status').default('pending'),
  
  // Extracted data
  extractedData: jsonb('extracted_data'),
  rawText: text('raw_text'),
  
  // AI metadata
  confidence: real('confidence'),
  fieldConfidences: jsonb('field_confidences'),
  summary: text('summary'),
  aiModel: text('ai_model'),
  
  // Timestamps
  invoiceDate: timestamp('invoice_date'),
  dueDate: timestamp('due_date'),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const lineItems = pgTable('line_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').references(() => invoices.id).notNull(),
  description: text('description'),
  quantity: real('quantity'),
  unitPrice: real('unit_price'),
  total: real('total'),
  category: text('category'),
  confidence: real('confidence'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const invoiceEmbeddings = pgTable('invoice_embeddings', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').references(() => invoices.id).notNull(),
  chunkText: text('chunk_text').notNull(),
  chunkIndex: integer('chunk_index').notNull(),
  embedding: vector('embedding', { dimensions: 1536 }), // OpenAI ada-002
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatConversations = pgTable('chat_conversations', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  conversationId: uuid('conversation_id').references(() => chatConversations.id).notNull(),
  role: text('role').notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  sources: jsonb('sources'), // Referenced invoice IDs
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const extractionLogs = pgTable('extraction_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  invoiceId: uuid('invoice_id').references(() => invoices.id).notNull(),
  model: text('model').notNull(),
  promptTokens: integer('prompt_tokens'),
  completionTokens: integer('completion_tokens'),
  latencyMs: integer('latency_ms'),
  rawResponse: jsonb('raw_response'),
  error: text('error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
```

#### TypeScript Types (packages/shared/src/types/invoice.ts)

```typescript
export interface ExtractedInvoiceData {
  invoiceNumber: string | null;
  date: string | null;
  dueDate: string | null;
  
  supplier: {
    name: string;
    address?: string;
    email?: string;
    phone?: string;
    taxId?: string;
  };
  
  buyer?: {
    name?: string;
    address?: string;
  };
  
  lineItems: LineItem[];
  
  subtotal: number | null;
  taxRate?: number;
  taxAmount: number | null;
  discount?: number;
  total: number;
  
  currency: string;
  paymentTerms?: string;
  notes?: string;
}

export interface LineItem {
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  total: number;
  category?: string;
}

export interface FieldConfidence {
  invoiceNumber: number;
  date: number;
  supplier: number;
  lineItems: number;
  total: number;
  [key: string]: number;
}

export interface Invoice {
  id: string;
  filename: string;
  status: 'uploaded' | 'processing' | 'extracted' | 'failed' | 'needs_review';
  paymentStatus: 'pending' | 'paid' | 'overdue' | 'cancelled';
  extractedData: ExtractedInvoiceData | null;
  confidence: number | null;
  fieldConfidences: FieldConfidence | null;
  summary: string | null;
  invoiceDate: Date | null;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  createdAt: Date;
}

export interface ExportOptions {
  format: 'csv' | 'xlsx';
  fields: string[];
  dateRange?: {
    start: Date;
    end: Date;
  };
  suppliers?: string[];
  includeLineItems: boolean;
}
```

---

## AI Prompt Engineering

### Invoice Extraction Prompt

```typescript
const EXTRACTION_SYSTEM_PROMPT = `You are an expert invoice data extraction system. Your task is to extract structured data from invoice images or text with high accuracy.

IMPORTANT RULES:
1. Extract ONLY information that is explicitly present in the invoice
2. Use null for any field that cannot be determined
3. For amounts, extract the exact numbers without currency symbols
4. Dates should be in ISO 8601 format (YYYY-MM-DD)
5. Be conservative - if uncertain, mark confidence as low
6. Line items should capture all individual charges

OUTPUT FORMAT:
Return a valid JSON object matching the ExtractedInvoiceData schema.`;

const EXTRACTION_USER_PROMPT = `Extract all invoice data from the following invoice.

Invoice content:
{invoice_content}

Return the extracted data as JSON matching this schema:
{
  "invoiceNumber": "string or null",
  "date": "YYYY-MM-DD or null",
  "dueDate": "YYYY-MM-DD or null",
  "supplier": {
    "name": "string (required)",
    "address": "string or undefined",
    "email": "string or undefined",
    "phone": "string or undefined",
    "taxId": "string or undefined"
  },
  "lineItems": [
    {
      "description": "string",
      "quantity": "number or null",
      "unitPrice": "number or null",
      "total": "number"
    }
  ],
  "subtotal": "number or null",
  "taxRate": "number or undefined",
  "taxAmount": "number or null",
  "total": "number (required)",
  "currency": "3-letter ISO code",
  "paymentTerms": "string or undefined"
}

Also provide a confidence score (0-1) for each major field.`;
```

### Chat System Prompt

```typescript
const CHAT_SYSTEM_PROMPT = `You are InvoLens AI, an intelligent assistant for invoice management. You help users understand their invoices, spending patterns, and financial data.

CAPABILITIES:
- Answer questions about specific invoices
- Analyze spending trends and patterns
- Compare costs across time periods or suppliers
- Identify potential issues (duplicates, unusual charges, overdue payments)
- Provide summaries and insights

GUIDELINES:
1. Always base answers on the actual invoice data provided
2. When citing specific invoices, include the invoice number
3. For financial calculations, show your work
4. If data is insufficient to answer, say so clearly
5. Proactively highlight relevant insights or concerns
6. Use clear, professional language

CONTEXT:
You have access to the user's invoice database through function calls.
Current date: {current_date}`;
```

### Prompt Engineering Best Practices

1. **Structured Output**: Always request JSON with explicit schemas
2. **Few-Shot Examples**: Include 2-3 examples for complex extractions
3. **Confidence Scoring**: Request confidence alongside extractions
4. **Error Handling**: Instruct model on handling ambiguous cases
5. **Iterative Refinement**: Use multi-turn for low-confidence results
6. **Context Window Management**: Chunk large invoices appropriately

### Handling Edge Cases

```typescript
const EDGE_CASE_INSTRUCTIONS = `
EDGE CASES TO HANDLE:
- Multi-page invoices: Combine data across pages
- Multiple currencies: Note each currency separately
- Handwritten elements: Mark as low confidence
- Poor image quality: Extract what's visible, note limitations
- Non-standard formats: Adapt extraction to available fields
- Missing totals: Calculate from line items if possible
- Date ambiguity (MM/DD vs DD/MM): Use context clues, default to locale
`;
```

---

## Appendix

### Development Environment Setup

```bash
# Prerequisites
# - Bun 1.1.x (https://bun.sh)
# - Docker & Docker Compose
# - PostgreSQL 17 (via Docker)

# Clone and setup
git clone https://github.com/your-org/involens.git
cd involens

# Install dependencies
bun install

# Start database
docker compose up -d postgres

# Run migrations
bun run db:migrate

# Start development servers
bun run dev
```

### Environment Variables

```env
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/involens

# AI Providers
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...

# Storage (local for dev, S3 for prod)
STORAGE_TYPE=local
STORAGE_PATH=./uploads
# AWS_ACCESS_KEY_ID=
# AWS_SECRET_ACCESS_KEY=
# AWS_S3_BUCKET=

# App
APP_URL=http://localhost:5173
API_URL=http://localhost:3000
NODE_ENV=development
```

### Performance Considerations

1. **PDF Processing**: Process PDFs in worker threads to avoid blocking
2. **Batch Uploads**: Queue large batches with progress tracking
3. **Caching**: Cache AI responses for identical invoices (hash-based)
4. **Embeddings**: Generate embeddings asynchronously after extraction
5. **Database**: Index frequently queried fields (supplier, date, status)

### Security Considerations

1. **File Validation**: Strict PDF validation before processing
2. **Input Sanitization**: Sanitize all user inputs and AI outputs
3. **Rate Limiting**: Implement rate limits on upload and chat endpoints
4. **Authentication**: Add auth before production (consider Lucia or Auth.js)
5. **Data Encryption**: Encrypt sensitive invoice data at rest
6. **Audit Logging**: Log all data access and modifications

### Cost Estimation (AI API)

| Operation | Model | Est. Cost per Invoice |
|-----------|-------|----------------------|
| Extraction | GPT-4o-mini | ~$0.01-0.03 |
| Extraction | GPT-4o (fallback) | ~$0.05-0.15 |
| Embedding | text-embedding-3-small | ~$0.0001 |
| Chat Query | GPT-4o | ~$0.01-0.05 |

**Monthly estimate for 1000 invoices**: $15-50 (depending on complexity)

### Resources & References

- [SvelteKit Documentation](https://kit.svelte.dev/docs)
- [Svelte 5 Runes](https://svelte.dev/docs/svelte/what-are-runes)
- [Bun Documentation](https://bun.sh/docs)
- [Hono Documentation](https://hono.dev/docs)
- [Drizzle ORM](https://orm.drizzle.team/docs/overview)
- [Vercel AI SDK](https://sdk.vercel.ai/docs)
- [OpenAI API](https://platform.openai.com/docs)
- [pgvector](https://github.com/pgvector/pgvector)

---

*This document serves as the foundation for InvoLens development. It should be updated as decisions are made and the project evolves.*
