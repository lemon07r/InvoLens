# InvoLens - Invoice Management Tool Technical Specification

> **Last Updated:** February 2026  
> **Project Status:** Ready for Development

---

## Executive Summary

InvoLens is an AI-powered invoice management tool designed to help businesses efficiently process, analyze, and manage invoices from various suppliers. The tool leverages AI for intelligent data extraction, summarization, and conversational querying.

### Core Value Proposition

- **Unified Invoice Processing**: Handle invoices from any supplier regardless of format
- **AI-Powered Intelligence**: Extract data, detect issues, identify trends automatically
- **Conversational Interface**: Natural language queries about invoice data
- **Export Flexibility**: CSV export for integration with existing accounting systems

---

## Tech Stack

### Runtime: Bun (Primary)

**Bun 1.3.x** is the preferred runtime for all TypeScript code:

| Feature | Bun Advantage |
|---------|---------------|
| **Speed** | 4x faster startup, 3x faster npm install |
| **TypeScript** | Native support, no transpilation needed |
| **Package Manager** | Built-in, fastest available |
| **Test Runner** | Built-in with Jest compatibility |
| **SQLite** | Built-in driver |
| **Node.js Compat** | Excellent - drop-in replacement for most packages |

**Fallback order**: Bun → Node.js (only when Bun doesn't work)

### Frontend: SvelteKit

| Package | Version |
|---------|---------|
| SvelteKit | 2.50.x |
| Svelte | 5.49.x |
| Tailwind CSS | 4.1.x |
| bits-ui | 2.15.x |
| Vite | 7.3.x |

**Why SvelteKit?**
- Compiles to vanilla JS with no virtual DOM overhead
- Significantly smaller bundles than React/Vue
- Built-in SSR/SSG, file-based routing
- Svelte 5 runes ($state, $derived, $effect) for reactivity

### Backend: Hono + TypeScript

| Package | Version |
|---------|---------|
| Hono | 4.11.x |
| @hono/zod-validator | 0.7.x |
| Kysely | 0.28.x |
| postgres (postgres.js) | 3.4.x |
| Zod | 4.3.x |

**Why Hono?**
- Ultrafast, works great with Bun
- Lightweight, Web Standards based
- Excellent middleware ecosystem

### Database: PostgreSQL + pgvector

- **PostgreSQL 17** with pgvector extension
- **Kysely** for type-safe SQL queries
- **postgres.js** as the driver

### PDF Extraction: Two-Tier Architecture

**Tier 1: unpdf (PRIMARY)** - For ALL text-based PDFs
- `unpdf` 1.4.x with `pdfjs-dist` 5.4.x
- ~8ms extraction time, MIT license
- In-process, serverless-ready
- No microservice needed

**Tier 2: Vision Fallback** - For scanned/image PDFs only
- Python service with pdfplumber for rendering to images
- Send images to vision-capable AI model

**Key Finding**: Table extraction is unreliable across ALL tools. Send raw text to AI for structured extraction instead.

### AI Integration: Provider-Agnostic

| Package | Version |
|---------|---------|
| ai (Vercel AI SDK) | 6.x |
| @ai-sdk/openai-compatible | 2.x |

**Initial Target Models:**
- **Chat/Extraction**: Kimi K2.5 (OpenAI-compatible)
- **Embeddings**: Qwen3-Embedding-8B
- **Reranking**: Qwen3-Reranker-8B

Four separate configurable endpoints allow swapping any provider.

### Email Integration: TypeScript (No Go Needed)

| Package | Version | Purpose |
|---------|---------|---------|
| imapflow | 1.2.8 | IMAP client (modern async/await) |
| postal-mime | 2.7.3 | Email parsing (zero deps, MIT-0) |
| @googleapis/gmail | 16.1.1 | Gmail API (1MB vs 199MB for full googleapis) |
| @microsoft/microsoft-graph-client | 3.0.7 | Outlook API |

**Why This Stack is Optimal for Bun:**

1. **imapflow** - Best-in-class IMAP client
   - Active maintenance (updated Jan 2026)
   - Memory-efficient chunked downloads (`chunkSize` default 64KB, `maxBytes` limit)
   - Custom logger support (disable pino for lower memory)
   - `fetchOne()` method as workaround for Bun async iterator edge cases
   - Connection pooling and IDLE support

2. **postal-mime** - Officially recommended by nodemailer maintainers
   - Zero dependencies (smallest attack surface, no supply chain risk)
   - ReadableStream support for memory-efficient large email parsing
   - Built-in security: `maxNestingDepth` (256), `maxHeadersSize` (2MB)
   - Works in Node.js, Bun, browsers, Cloudflare Workers
   - Full TypeScript support

3. **@googleapis/gmail** - Lightweight Gmail integration
   - Only 1MB unpacked (vs 199MB for full `googleapis` package)
   - OAuth2 handling built-in
   - Official Google SDK

**Bun Compatibility Notes:**
- mailparser slowness issue fixed in Bun 1.2.8+ (PR #18889)
- Bun 1.3.x fully compatible with imapflow and postal-mime
- For async iterator edge cases, use `search()` + `fetchOne()` loop pattern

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
```

---

## MVP Features

### 1. PDF Upload & Processing
- Drag-and-drop multiple file upload
- Progress indicators, file validation
- Two-tier extraction (unpdf → vision fallback)

### 2. AI-Powered Data Extraction
- Invoice number, dates, supplier details
- Line items with quantity, unit price, total
- Subtotal, tax, total, currency
- Math reconciliation validation
- Confidence scoring per field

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

CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  supplier_id UUID REFERENCES suppliers(id),
  document_id UUID NOT NULL REFERENCES documents(id),
  status TEXT NOT NULL DEFAULT 'uploaded',
  extracted_data JSONB,
  confidence REAL,
  summary TEXT,
  invoice_date TIMESTAMPTZ,
  due_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE invoice_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id),
  page INT,
  chunk_index INT NOT NULL,
  chunk_text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE invoice_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chunk_id UUID NOT NULL REFERENCES invoice_chunks(id),
  embedding_model TEXT NOT NULL,
  embedding vector(4096) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX invoice_embeddings_hnsw ON invoice_embeddings 
  USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 128);
CREATE INDEX invoices_workspace_date_idx ON invoices (workspace_id, invoice_date);
```

---

## Environment Variables

```env
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/involens

# Chat / Q&A (Kimi K2.5)
CHAT_BASE_URL=https://api.moonshot.cn/v1
CHAT_API_KEY=your-key
CHAT_MODEL=kimi-k2.5

# Extraction (can be same as chat)
EXTRACTION_BASE_URL=https://api.moonshot.cn/v1
EXTRACTION_API_KEY=your-key
EXTRACTION_MODEL=kimi-k2.5

# Embeddings (Qwen3-Embedding-8B)
EMBEDDING_BASE_URL=https://your-provider/v1
EMBEDDING_API_KEY=your-key
EMBEDDING_MODEL=Qwen3-Embedding-8B
EMBEDDING_DIMS=4096

# Reranking (Qwen3-Reranker-8B)
RERANK_BASE_URL=https://your-provider/v1
RERANK_API_KEY=your-key
RERANK_MODEL=Qwen3-Reranker-8B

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
│   │   └── package.json
│   │
│   └── api/                    # Hono backend
│       ├── src/
│       │   ├── routes/
│       │   ├── services/
│       │   ├── db/
│       │   └── lib/
│       │       ├── ai/
│       │       │   ├── clients/
│       │       │   └── prompts.ts
│       │       ├── pdf/
│       │       └── email/
│       │           ├── imap-client.ts
│       │           ├── gmail-client.ts
│       │           └── outlook-client.ts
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
├── docker-compose.yml
└── package.json
```

---

## Key Implementation Notes

### PDF Extraction Strategy

1. **Always use unpdf first** - It achieves identical quality (12/12) to Python alternatives
2. **Table extraction is unreliable** - Don't try to extract tables programmatically; send raw text to AI
3. **Vision fallback only for scanned PDFs** - Check if text length < 50 chars

### RAG Pipeline

1. **Query understanding** - Extract filters (supplier, date range, invoice number)
2. **Vector search** - Top 50 candidates from pgvector
3. **Rerank** - Use Qwen3-Reranker to get top 8-12
4. **Answer with citations** - Require citations for any invoice-specific claims

### Chunking Strategy

- `page_text` - Full page text for broad recall
- `header` - Vendor/buyer blocks, identifiers
- `totals` - Subtotal, tax, total (keep small for precise citations)
- `line_items_group` - 10-20 rows per chunk with header repeated

### Bundle PDF Handling

Detect invoice boundaries using:
- `Invoice #` / `INV-` patterns
- `Bill To` / `Ship To` / `Remit To` blocks
- Totals blocks resetting
- `PAGE: 1 OF` pattern

---

## API Endpoints

```
POST   /api/upload              # Upload PDF(s)
GET    /api/invoices            # List invoices (paginated)
GET    /api/invoices/:id        # Get single invoice
PATCH  /api/invoices/:id        # Update invoice
DELETE /api/invoices/:id        # Delete invoice

POST   /api/chat                # Send chat message (streaming)
GET    /api/chat/history        # Get chat history

POST   /api/export              # Generate CSV export
GET    /api/export/:id          # Download export file

GET    /api/analytics/summary   # Summary statistics
GET    /api/analytics/trends    # Spending trends

POST   /api/email/connect       # Connect email account (IMAP/Gmail/Outlook)
GET    /api/email/accounts      # List connected accounts
DELETE /api/email/accounts/:id  # Disconnect account
POST   /api/email/fetch         # Fetch invoices from email
GET    /api/email/status        # Get fetch job status
```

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

---

## Cost Estimation (per 1000 invoices/month)

| Provider | Estimated Cost |
|----------|---------------|
| Kimi + Qwen | $10-30 |
| OpenAI | $15-50 |
| Self-hosted | Infrastructure only |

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
        throw new Error(`Rerank failed: ${response.status} - ${error}`);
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

export const invoiceExtractionSchema = z.object({
  invoiceNumber: z.string().nullable().describe('Invoice number/ID'),
  date: z.string().nullable().describe('Invoice date (YYYY-MM-DD)'),
  dueDate: z.string().nullable().describe('Due date (YYYY-MM-DD)'),
  
  supplier: supplierSchema,
  
  lineItems: z.array(lineItemSchema).describe('List of line items'),
  
  subtotal: z.number().nullable().describe('Subtotal before tax'),
  taxRate: z.number().optional().describe('Tax rate as decimal'),
  taxAmount: z.number().nullable().describe('Total tax amount'),
  discount: z.number().optional().describe('Discount amount'),
  total: z.number().describe('Grand total'),
  
  currency: z.string().length(3).describe('ISO 4217 currency code'),
  paymentTerms: z.string().optional().describe('Payment terms'),
});

export type ExtractedInvoiceData = z.infer<typeof invoiceExtractionSchema>;

// Validation with math reconciliation
export function validateExtractedInvoice(data: ExtractedInvoiceData) {
  const issues: { field: string; issue: string; severity: 'error' | 'warning' }[] = [];
  
  // Math reconciliation
  const lineItemsTotal = data.lineItems.reduce((sum, item) => sum + (item.total || 0), 0);
  const calculatedTotal = lineItemsTotal + (data.taxAmount || 0) - (data.discount || 0);
  const tolerance = 0.02;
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

  // Step 3: Rerank with Qwen3-Reranker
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
4. Dates should be in YYYY-MM-DD format
5. Be conservative - if uncertain, mark confidence as low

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

#### Frontend (apps/web/package.json)

```json
{
  "dependencies": {
    "@sveltejs/kit": "^2.50.0",
    "svelte": "^5.49.0",
    "bits-ui": "^2.15.0",
    "tailwind-variants": "^0.3.0",
    "clsx": "^2.1.0",
    "tailwind-merge": "^3.0.0",
    "lucide-svelte": "^0.563.0"
  },
  "devDependencies": {
    "@sveltejs/adapter-auto": "^6.0.0",
    "@sveltejs/vite-plugin-svelte": "^5.0.0",
    "tailwindcss": "^4.1.0",
    "@tailwindcss/vite": "^4.1.0",
    "typescript": "^5.8.0",
    "vite": "^7.3.0"
  }
}
```

#### Backend (apps/api/package.json)

```json
{
  "dependencies": {
    "hono": "^4.11.0",
    "@hono/zod-validator": "^0.7.0",
    "kysely": "^0.28.0",
    "postgres": "^3.4.0",
    "ai": "^6.0.0",
    "@ai-sdk/openai-compatible": "^2.0.0",
    "zod": "^4.3.0",
    "unpdf": "^1.4.0",
    "pdfjs-dist": "^5.4.0",
    "nanoid": "^5.1.0",
    "date-fns": "^4.1.0",
    "imapflow": "^1.2.8",
    "postal-mime": "^2.7.3",
    "@googleapis/gmail": "^16.1.1",
    "@microsoft/microsoft-graph-client": "^3.0.7"
  },
  "devDependencies": {
    "kysely-codegen": "^0.18.0",
    "@types/bun": "^1.3.0",
    "typescript": "^5.8.0"
  }
}
```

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
