# InvoLens - Invoice Management Tool Research Document

> **Last Updated:** February 2026  
> **Project Status:** Research & Planning Phase  
> **Document Version:** 1.4

---

## Key Updates (v1.4)

This version includes major simplifications based on comprehensive PDF extraction tool testing:

### unpdf as Primary PDF Extraction (NEW in v1.4)
- **`unpdf` is now the PRIMARY extraction tool** - No microservice needed for most invoices
- Tested against pdfplumber, PyMuPDF, pypdf, pdfminer.six - all achieved identical text quality (12/12)
- **8.1ms average extraction time** with Bun (fastest MIT-licensed option)
- Table extraction is unreliable across ALL tools - use AI parsing instead
- Vision fallback only needed for scanned/image PDFs

### Simplified Two-Tier Architecture (NEW in v1.4)
- **Tier 1: `unpdf`** - Primary extraction for ALL text-based PDFs (in-process, ~8ms)
- **Tier 2: Vision Extraction** - Fallback for scanned/image PDFs only
- Removed PDF microservice requirement - simplifies deployment significantly

### Updated Runtime Preference (NEW in v1.4)
- **Bun** is the preferred runtime (fastest, best DX)
- **Deno** as second choice ONLY when not using compatibility layer (native Deno APIs)
- **Node.js** as last resort when Bun/Deno don't work
- Rationale: Deno's Node.js compatibility layer adds overhead; prefer native runtimes

### PDF Extraction Tool Comparison Results (NEW in v1.4)
| Tool | Avg Time | License | Quality | Recommendation |
|------|----------|---------|---------|----------------|
| PyMuPDF | 3.1ms | ⚠️ AGPL | 12/12 | Avoid (license) |
| **unpdf (Bun)** | 8.1ms | ✅ MIT | 12/12 | **PRIMARY** |
| pypdf | 12.5ms | ✅ BSD | 12/12 | Python fallback |
| pdfminer.six | 51.7ms | ✅ MIT | 12/12 | Not needed |
| pdfplumber | 69.8ms | ✅ MIT | 12/12 | Vision rendering only |

---

## Key Updates (v1.3)

This version includes improvements based on hands-on testing with real invoice samples and package version verification:

### Three-Tier PDF Extraction Strategy (SUPERSEDED in v1.4)
- **Tier 1: `unpdf`** - In-process extraction using PDF.js, fast and serverless-ready
- **Tier 2: PDF Microservice** - pdfplumber for table extraction when needed
- **Tier 3: Vision Extraction** - AI-powered extraction for scanned/image PDFs
- Intelligent fallback based on quality assessment and table detection needs
- Reduces microservice calls for simple invoices, improving performance and reducing complexity

**Note:** v1.4 testing showed table extraction is unreliable across ALL tools. The microservice tier has been removed in favor of AI parsing.

### Improved Invoice Boundary Detection (NEW in v1.3)
- Added patterns for "CUSTOMER INVOICE", "SALES INVOICE", "ORDER NUMBER"
- Better detection of multi-invoice bundle PDFs (tested on 51-page sample)
- `PAGE: 1 OF` pattern detection for document boundaries

### Package Version Updates (NEW in v1.3)
- FastAPI updated to 0.128.x (was 0.115.x)
- @hono/zod-validator updated to 0.7.x (was 0.5.x)
- All other versions verified against npm/PyPI registries

### New Warnings & Considerations (NEW in v1.3)
- **PyMuPDF AGPL License Warning**: Not suitable for commercial use without licensing
- **Rust Microservice Limitation**: pdfium-render lacks table extraction; Python recommended for invoices
- **unpdf as First-Tier Option**: Can eliminate microservice dependency for simple invoices

---

## Key Updates (v1.2)

This version includes significant improvements based on additional research and requirements:

### JavaScript Runtime Preference (UPDATED in v1.4)
- **Bun** is the preferred runtime wherever possible (fastest, best DX)
- **Deno** as second choice ONLY when using native Deno APIs (not the Node.js compatibility layer)
- **Node.js** as last resort when Bun and native Deno don't work
- Applies to: SvelteKit frontend, Hono backend, scripts, and tooling

**Rationale:** Deno's Node.js compatibility layer adds overhead and complexity. If you need Node.js compatibility, use Bun (which has better Node.js compatibility). Only use Deno when leveraging its native APIs and ecosystem.

**Important nuance (deployment reality):** some hosting providers and adapters assume `Node.js` for SSR. If you want “Bun-first” locally but still deploy reliably, treat the runtime as an *implementation detail* behind standard `fetch`/Web APIs and keep a small compatibility surface so you can run on `Bun`, `Deno`, or `Node.js` depending on target.

### PDF Quality Priority for MVP (UPDATED in v1.4)
- **PDF extraction quality is now critical for MVP**, not post-MVP
- **Simplified architecture (v1.4)**: unpdf for all text-based PDFs, vision fallback for scanned only
- No microservice needed for text extraction - unpdf achieves identical quality (12/12)
- Vision rendering service (pdfplumber) only needed for scanned/image PDFs
- See v1.4 updates for full testing results and architecture changes

### Provider-Agnostic Design
- **Fully provider-agnostic AI layer** using `@ai-sdk/openai-compatible` (v2.x)
- Four separate configurable endpoints: Chat, Extraction, Embedding, Reranker
- Initial release targets: **Kimi K2.5** (chat/extraction), **Qwen3-Embedding-8B**, **Qwen3-Reranker-8B**
- Easy swap to **any OpenAI-compatible provider** (OpenAI, Kimi, vLLM, Ollama, etc.).

**Note:** Anthropic is not natively OpenAI-compatible; to support it you’ll either use the Anthropic provider in the AI SDK, or run a compatibility proxy that exposes an OpenAI-style API.

### Reranker Support
- Added **Qwen3-Reranker-8B** integration for improved RAG quality
- Complete reranker client implementation with custom HTTP transport
- RAG pipeline with vector search → rerank → answer with citations

### Updated Package Versions (Feb 2026)
| Package | Version |
|---------|---------|
| Svelte | 5.49.x |
| SvelteKit | 2.50.x |
| Bun | 1.3.x |
| Deno (fallback) | 2.x |
| Hono | 4.11.x |
| Vercel AI SDK | 6.x |
| Kysely | 0.28.x |
| Tailwind CSS | 4.1.x |
| Vite | 7.3.x |
| Zod | 4.3.x |
| pdfplumber (Python) | 0.11.x |
| FastAPI (Python) | 0.128.x |
| pdfium-render (Rust) | 0.8.x |
| Axum (Rust) | 0.8.x |

### New Implementation Details
- **unpdf as primary PDF extraction** (v1.4 update: no microservice needed)
- PDF processing with text extraction + AI parsing (table extraction unreliable)
- Zod 4.x schema with math reconciliation validation
- Complete RAG pipeline implementation with reranking
- Vision rendering service for scanned PDFs only (optional)
- Comprehensive environment variable configuration

### Known Issues & Considerations

1. **Kimi K2.5 Vision Support**: Verify that Kimi K2.5 supports vision/multimodal input for the PDF vision fallback path. If not, configure a separate vision-capable model for `EXTRACTION_*` env vars when processing scanned PDFs.

2. **Reranker API Variance**: The reranker API format varies by provider. The implementation assumes a `/rerank` endpoint with `{ query, documents, top_n }` request format. Adjust the `RerankerClient` if your provider uses a different contract.

3. **pgvector Dimension Lock**: pgvector requires fixed dimensions per column. If you change embedding models (different dimensions), you'll need to re-embed all documents or use a migration strategy.

4. **Bun + unpdf Compatibility**: unpdf (which wraps pdfjs-dist) works well with Bun. Testing showed 8.1ms average extraction time with identical quality to Python alternatives.

5. **Vision Rendering Service (Optional)**: The Python pdfplumber service is only needed for scanned/image PDFs. Most text-based invoices work with unpdf alone.

6. **Rate Limiting**: Implement rate limiting before production to prevent API cost overruns. Consider using Redis for distributed rate limiting.

7. **PyMuPDF License Warning**: PyMuPDF (pymupdf) uses AGPL license which requires open-sourcing your code or purchasing a commercial license. For commercial projects, use unpdf (MIT) or pdfplumber (MIT).

8. **unpdf is PRIMARY (v1.4)**: Testing showed unpdf achieves identical quality to Python alternatives (12/12) while being 8.6x faster. Use unpdf for ALL text-based PDFs, not just simple ones.

---

## Table of Contents

1. [Key Updates (v1.4)](#key-updates-v14)
2. [Key Updates (v1.3)](#key-updates-v13)
3. [Key Updates (v1.2)](#key-updates-v12)
4. [Executive Summary](#executive-summary)
5. [Tech Stack Analysis](#tech-stack-analysis)
6. [MVP Feature Set & Architecture](#mvp-feature-set--architecture)
7. [Extended Features](#extended-features)
8. [Technical Implementation Plan](#technical-implementation-plan)
9. [AI Prompt Engineering](#ai-prompt-engineering)
10. [Appendix](#appendix)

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

#### JavaScript Runtime Preference: Bun > Deno (native) > Node.js

**Runtime Priority Order:**
1. **Bun** (preferred) - Use wherever possible
2. **Deno** (second choice) - ONLY when using native Deno APIs, NOT the Node.js compatibility layer
3. **Node.js** (last resort) - Only when Bun and native Deno don't work

**Why this order?** Deno's Node.js compatibility layer (`npm:` specifiers, `node:` built-ins) adds overhead and complexity. If you need Node.js compatibility, Bun provides better Node.js compatibility with less friction. Only use Deno when leveraging its native APIs and ecosystem (Deno.* APIs, deno.land modules, etc.).

#### Why Bun over Node.js?

| Feature | Bun | Node.js |
|---------|-----|--------|
| **Speed** | 4x faster startup, 3x faster npm install | Baseline |
| **Built-in Bundler** | Yes (useful for scripts and small services; SvelteKit still uses Vite) | No |
| **TypeScript** | Native support, no transpilation needed | Requires ts-node/tsx |
| **Package Manager** | Built-in, fastest available | npm/yarn/pnpm |
| **Test Runner** | Built-in with Jest compatibility | Requires Jest/Vitest |
| **SQLite** | Built-in driver | Requires better-sqlite3 |
| **Node.js Compat** | Excellent - drop-in replacement for most packages | N/A (is Node.js) |

#### When to Use Deno (Native Mode Only)

Use Deno ONLY when leveraging its native features, NOT as a Node.js compatibility layer:

| Scenario | Use Deno |
|----------|----------|
| **Native Deno APIs** | Using Deno.* APIs (Deno.serve, Deno.readFile, etc.) |
| **deno.land modules** | Using modules from deno.land/x or jsr.io |
| **Security-sensitive scripts** | Deno's permission system is more granular |
| **Web standard compliance** | Deno has stricter web API compliance |

**DO NOT use Deno for:**
- Running npm packages via `npm:` specifiers (use Bun instead)
- Using `node:` built-in compatibility (use Bun instead)
- General Node.js replacement (use Bun instead)

**Note**: For InvoLens MVP, Bun should handle all requirements. Deno is documented only for cases where native Deno features are specifically needed.

**Recommended Frontend Stack:**
- **Runtime**: Bun 1.3.x
- **Framework**: SvelteKit 2.50.x with Svelte 5.49.x
- **Styling**: Tailwind CSS 4.1.x
- **UI Components**: shadcn-svelte / bits-ui 2.15.x (Radix-based components)
- **State Management**: Svelte 5 runes ($state, $derived, $effect)
- **File Upload**: Custom drag-and-drop with native File API
- **Build Tool**: Vite 7.3.x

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
- **Runtime**: Bun 1.3.x (preferred) | Deno 2.x native (second) | Node.js 22.x (last resort)
- **Framework**: Hono 4.11.x (ultrafast, works great with Bun and Deno)
- **PDF Libraries**: unpdf 1.4.x (PRIMARY - MIT, 8ms extraction, serverless-ready)
- **AI Integration**: Vercel AI SDK 6.x with @ai-sdk/openai-compatible 2.x

**Runtime Selection Guide:**
```
Can Bun run it? ──Yes──► Use Bun
       │
       No
       │
       ▼
Need native Deno features? ──Yes──► Use Deno (native mode)
       │
       No
       │
       ▼
Use Node.js (document why, last resort)
```

**Important:** Do NOT use Deno's Node.js compatibility layer (`npm:` specifiers). If you need npm packages, use Bun which has better Node.js compatibility.

#### **Recommendation: Simplified Architecture with unpdf (UPDATED v1.4)**

Based on comprehensive testing (v1.4), **unpdf provides identical text extraction quality** to Python/Rust alternatives while being faster and simpler:

| Tool | Avg Time | License | Quality | Notes |
|------|----------|---------|---------|-------|
| **unpdf (Bun)** | 8.1ms | ✅ MIT | 12/12 | **PRIMARY - No microservice needed** |
| pdfplumber | 69.8ms | ✅ MIT | 12/12 | Vision rendering fallback only |
| PyMuPDF | 3.1ms | ⚠️ AGPL | 12/12 | Avoid (license risk) |

**Key Finding:** Table extraction is unreliable across ALL tools (Python, Rust, TypeScript). The optimal strategy is:
1. **Extract raw text** using unpdf (fast, in-process, MIT license)
2. **Send raw text to AI** for structured extraction (Kimi K2.5)
3. **Use Zod schema validation** to ensure extracted data is correct

**MVP Architecture (Simplified):**
```
SvelteKit Frontend
        ↓
TypeScript Backend (Bun + Hono)
        ↓
┌───────────────────┬────────────────────┐
│  unpdf (in-proc)  │   AI Services      │
│  ~8ms extraction  │   (Kimi/Qwen)      │
└───────────────────┴────────────────────┘
        ↓ (scanned PDFs only)
┌───────────────────┐
│  Vision Fallback  │
│  (pdfplumber/img) │
└───────────────────┘
```

**Why unpdf is now PRIMARY (not microservice):**
- **Same quality**: All tools achieved 12/12 on extraction quality tests
- **Faster**: 8.1ms vs 69.8ms (pdfplumber) - 8.6x faster
- **Simpler**: No Docker, no microservice, no network calls
- **Serverless-ready**: Works in Cloudflare Workers, Vercel Edge, etc.
- **MIT license**: Commercially safe

**When to use Python microservice (pdfplumber):**
- Vision fallback: Rendering PDFs to images for scanned/image PDFs
- NOT for text extraction (unpdf is faster and equally accurate)

**Legacy: PDF Microservice Options (for vision fallback only)**

| Option | Stack | Use Case | License |
|--------|-------|----------|----------|
| **A** | Python + pdfplumber | Render to images for vision | MIT ✅ |
| **B** | Rust + pdfium-render | High-volume image rendering | Apache-2.0 ✅ |

---

### AI/LLM Integration Options

#### Provider-Agnostic Requirement (OpenAI-Compatible APIs)

This project must be **provider agnostic** and work with **any OpenAI-compatible API** (not just OpenAI). Treat “OpenAI-compatible” as the primary transport contract: a base URL, an API key, optional custom headers, and a model name.

For the initial release, the intended model set is:
- **Chat / reasoning / summarization / Q&A**: `Kimi K2.5` (OpenAI-compatible endpoint)
- **Embeddings**: `Qwen3-Embedding-8B` (OpenAI-compatible endpoint)
- **Reranking** (for RAG quality): `Qwen3-Reranker-8B` (OpenAI-compatible endpoint)

Even if chat and extraction share the same model initially, keep them **separately configurable** so you can swap one without touching the other.

##### Minimal model configuration contract

Use **three independent model endpoints** (they may share `baseURL`, but don’t assume they will):

```env
# Chat / Q&A
CHAT_BASE_URL=
CHAT_API_KEY=
CHAT_MODEL=
CHAT_HEADERS_JSON={}

# Structured extraction (invoice → schema)
EXTRACTION_BASE_URL=
EXTRACTION_API_KEY=
EXTRACTION_MODEL=
EXTRACTION_HEADERS_JSON={}

# Embeddings
EMBEDDING_BASE_URL=
EMBEDDING_API_KEY=
EMBEDDING_MODEL=
EMBEDDING_DIMS=
EMBEDDING_HEADERS_JSON={}

# Reranking
RERANK_BASE_URL=
RERANK_API_KEY=
RERANK_MODEL=
RERANK_HEADERS_JSON={}
```

Implementation note: you can still use a unifying SDK (e.g., `Vercel AI SDK`), but keep a **domain-level abstraction** so you’re not locked into a specific SDK’s object model or provider quirks.

##### Internal interfaces (recommended)

Define three internal clients and one common transport:
- `LLMClient` (chat + JSON/schema extraction)
- `EmbeddingClient`
- `RerankerClient`
- `OpenAICompatibleTransport` (handles `baseURL`, `apiKey`, headers, retries, timeouts, rate limits)

This enables Kimi/Qwen today and any future OpenAI-compatible provider tomorrow.

##### Provider-Agnostic Implementation (Code Examples)

**1. Chat/Extraction Client using @ai-sdk/openai-compatible:**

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
    // For general chat/Q&A
    async chat(messages: { role: 'user' | 'assistant' | 'system'; content: string }[]) {
      return generateText({ model, messages });
    },

    // For structured extraction with Zod schema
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

// Usage:
// const chatClient = createChatClient({
//   baseURL: process.env.CHAT_BASE_URL!,
//   apiKey: process.env.CHAT_API_KEY!,
//   model: process.env.CHAT_MODEL!, // e.g., 'kimi-k2.5'
// });
```

**2. Embedding Client:**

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

// Usage:
// const embeddingClient = createEmbeddingClient({
//   baseURL: process.env.EMBEDDING_BASE_URL!,
//   apiKey: process.env.EMBEDDING_API_KEY!,
//   model: 'Qwen3-Embedding-8B',
//   dimensions: 1024, // or as configured
// });
```

**3. Reranker Client (Custom Implementation):**

Rerankers like Qwen3-Reranker-8B typically use a different API pattern than standard OpenAI chat/embedding endpoints. They accept a query and a list of documents, returning relevance scores.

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
      // Qwen3-Reranker and similar models typically use /rerank endpoint
      // Adjust endpoint path based on your provider's API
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
      
      // Normalize response format (varies by provider)
      // Common format: { results: [{ index, relevance_score, document }] }
      return data.results.map((r: any) => ({
        index: r.index,
        relevanceScore: r.relevance_score ?? r.score,
        document: r.document ?? documents[r.index],
      }));
    },
  };
}

// Usage:
// const rerankerClient = createRerankerClient({
//   baseURL: process.env.RERANK_BASE_URL!,
//   apiKey: process.env.RERANK_API_KEY!,
//   model: 'Qwen3-Reranker-8B',
// });
// 
// const reranked = await rerankerClient.rerank(
//   'What is the total amount?',
//   ['Invoice total: $500', 'Payment terms: Net 30', 'Subtotal: $450'],
//   2 // top 2
// );
```

**4. Unified AI Service Factory:**

```typescript
// apps/api/src/lib/ai/index.ts
import { createChatClient } from './clients/chat-client';
import { createEmbeddingClient } from './clients/embedding-client';
import { createRerankerClient } from './clients/reranker-client';

export function createAIServices() {
  // Chat client (for Q&A, summaries)
  const chat = createChatClient({
    baseURL: process.env.CHAT_BASE_URL!,
    apiKey: process.env.CHAT_API_KEY!,
    model: process.env.CHAT_MODEL!,
    headers: JSON.parse(process.env.CHAT_HEADERS_JSON || '{}'),
  });

  // Extraction client (can be same as chat or different model)
  const extraction = createChatClient({
    baseURL: process.env.EXTRACTION_BASE_URL!,
    apiKey: process.env.EXTRACTION_API_KEY!,
    model: process.env.EXTRACTION_MODEL!,
    headers: JSON.parse(process.env.EXTRACTION_HEADERS_JSON || '{}'),
  });

  // Embedding client
  const embedding = createEmbeddingClient({
    baseURL: process.env.EMBEDDING_BASE_URL!,
    apiKey: process.env.EMBEDDING_API_KEY!,
    model: process.env.EMBEDDING_MODEL!,
    // Defaulting to 4096 because this project prioritizes semantic quality and
    // Qwen3-Embedding-8B supports user-defined output dims up to 4096.
    dimensions: parseInt(process.env.EMBEDDING_DIMS || '4096'),
    headers: JSON.parse(process.env.EMBEDDING_HEADERS_JSON || '{}'),
  });

  // Reranker client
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

#### PDF Parsing & Data Extraction

| Solution | Approach | Pros | Cons |
|----------|----------|------|------|
| **OpenAI GPT-4o** | Vision API for PDF images | Excellent accuracy, handles any format | Cost per page, requires API |
| **Claude 3.5 Sonnet** | Vision + long context | Great reasoning, 200K context | Cost, API dependency |
| **Google Gemini 2.0** | Multimodal processing | Good accuracy, competitive pricing | Newer, less battle-tested |
| **Mistral Large** | Open-weight option | Can self-host, good accuracy | Requires infrastructure |
| **Local LLMs (Ollama)** | Self-hosted (Llama 3.2, Qwen 2.5) | Privacy, no API costs | Lower accuracy, needs GPU |

#### Recommended AI Strategy

**Primary (initial release): Kimi + Qwen (OpenAI-compatible)**
- **Extraction + summarization + Q&A**: `Kimi K2.5`
- **Embeddings**: `Qwen3-Embedding-8B`
- **Reranking**: `Qwen3-Reranker-8B`

**Why this split matters**
- Embeddings and rerankers are specialized; using purpose-built models materially improves invoice Q&A quality and reduces “wrong snippet” errors.
- Keeping three endpoints makes the system resilient to model/provider changes.

**Local-only mode (later, optional)**
- Offer a local deployment option for privacy-sensitive customers (not required for MVP).
- If/when implemented, keep the PDF pipeline and AI adapters behind service boundaries so you can swap cloud vs local without rewriting core logic.

#### PDF robustness strategy (UPDATED v1.4)

Invoices vary widely (text PDFs, scanned images, odd encodings). Based on comprehensive testing, use a **simplified two-tier pipeline**:

```
Tier 1: unpdf (in-process, PRIMARY for ALL text-based PDFs)
         ↓ (only if scanned/image PDF detected)
Tier 2: Vision extraction (render to images → AI)
```

**Why two tiers instead of three?**
- Testing showed ALL tools (unpdf, pdfplumber, PyMuPDF, pypdf, pdfminer) achieve identical text quality (12/12)
- Table extraction is unreliable across ALL tools - AI parsing is more reliable
- unpdf is 8.6x faster than pdfplumber (8.1ms vs 69.8ms)
- No microservice = simpler deployment, lower latency, serverless-compatible

##### Tier 1: Primary Extraction with unpdf (ALL text-based PDFs)

Use `unpdf` for ALL text-based PDFs (not just "simple" ones):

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
  
  // Note: Table extraction is unreliable across all tools - AI parsing handles line items
  // Quality assessment focuses on whether we have extractable text, not table structure
  
  const confidence = [
    hasMinLength ? 0.30 : 0,
    hasCurrency ? 0.30 : 0,
    hasDate ? 0.20 : 0,
    hasKeywords ? 0.20 : 0,
  ].reduce((a, b) => a + b, 0);
  
  // Text extraction is "good" if we have meaningful content - AI will parse the rest
  const isGood = hasMinLength && hasCurrency && (hasDate || hasKeywords);
  
  return { isGood, confidence, issues };
}
```

##### Tier 2: Vision Extraction (Scanned/Image PDFs Only)

When Tier 1 detects a scanned or image-based PDF (no extractable text), use vision:

```typescript
// apps/api/src/lib/pdf/two-tier-extractor.ts
import { extractWithUnpdf } from './unpdf-extractor';
import { renderToImages } from './vision-renderer';
import { extractWithVision } from './vision-extractor';

export async function extractPDF(buffer: Buffer) {
  // Tier 1: Extract with unpdf (PRIMARY for all text-based PDFs)
  const result = await extractWithUnpdf(buffer);
  
  // Check if this is a scanned/image PDF (no extractable text)
  const isScannedPDF = result.text.length < 50 || result.quality.issues.includes('text_too_short');
  
  if (!isScannedPDF) {
    // Text extraction successful - send to AI for structured parsing
    return {
      ...result,
      tier: 1,
      method: 'unpdf',
    };
  }
  
  // Tier 2: Vision extraction for scanned PDFs
  const images = await renderToImages(buffer); // Use pdfplumber service or sharp
  const visionResult = await extractWithVision(images); // Send to vision-capable AI
  
  return {
    ...visionResult,
    tier: 2,
    method: 'vision',
    reason: 'scanned_pdf_detected',
  };
}
```

**Key insight:** Table extraction is unreliable across ALL tools. Instead of trying to extract tables programmatically, send the raw text to AI (Kimi K2.5) for structured extraction. The AI handles varied invoice formats better than any table extraction library.

##### Vision Rendering Service (for scanned PDFs only)

For rendering scanned PDFs to images, use a lightweight Python service with pdfplumber or pypdf+Pillow:

---

###### Option A: Python Vision Rendering Service (Recommended for scanned PDFs)

**Why pdfplumber for vision rendering?**
- MIT license (commercially safe)
- Excellent PDF-to-image rendering via `page.to_image()`
- Handles complex PDF layouts reliably
- Note: Table extraction is NOT used - AI parsing is more reliable

**Directory Structure:**
```
services/
└── pdf-service-python/
    ├── Dockerfile
    ├── requirements.txt
    ├── main.py
    └── pdf_processor.py
```

**requirements.txt:**
```
fastapi==0.128.0
uvicorn==0.34.0
pdfplumber==0.11.9
Pillow==11.1.0
python-multipart==0.0.20
```

**main.py (FastAPI Service):**
```python
# services/pdf-service-python/main.py
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
from pdf_processor import PDFProcessor
import base64
import io

app = FastAPI(title="InvoLens PDF Service", version="1.0.0")
processor = PDFProcessor()

@app.get("/health")
async def health():
    return {"status": "healthy", "service": "pdf-service-python"}

@app.post("/extract")
async def extract_text(file: UploadFile = File(...)):
    """Extract text and tables from PDF with quality assessment."""
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(400, "File must be a PDF")
    
    content = await file.read()
    result = processor.extract(content)
    return JSONResponse(result)

@app.post("/render")
async def render_pages(file: UploadFile = File(...), dpi: int = 150):
    """Render PDF pages to images for vision model fallback."""
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(400, "File must be a PDF")
    
    content = await file.read()
    images = processor.render_to_images(content, dpi=dpi)
    return JSONResponse({
        "images": [base64.b64encode(img).decode() for img in images],
        "page_count": len(images),
        "format": "png",
        "dpi": dpi
    })

@app.post("/tables")
async def extract_tables(file: UploadFile = File(...)):
    """Extract tables specifically (for invoice line items)."""
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(400, "File must be a PDF")
    
    content = await file.read()
    tables = processor.extract_tables(content)
    return JSONResponse({"tables": tables})

@app.post("/process")
async def process_pdf(file: UploadFile = File(...)):
    """Full processing: text + tables + quality assessment + optional images."""
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(400, "File must be a PDF")
    
    content = await file.read()
    result = processor.process_full(content)
    return JSONResponse(result)
```

**pdf_processor.py (Core Logic):**
```python
# services/pdf-service-python/pdf_processor.py
import pdfplumber
from PIL import Image
import io
import re
from typing import List, Dict, Any

class PDFProcessor:
    def __init__(self):
        self.min_text_length = 100
        self.garbage_threshold = 0.1
    
    def extract(self, pdf_bytes: bytes) -> Dict[str, Any]:
        """Extract text with quality assessment."""
        with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
            pages_text = []
            for page in pdf.pages:
                text = page.extract_text() or ""
                pages_text.append(text)
            
            full_text = "\n\n".join(pages_text)
            quality = self._assess_quality(full_text)
            
            return {
                "text": full_text,
                "pages_text": pages_text,
                "page_count": len(pdf.pages),
                "quality": quality,
                "method": "text"
            }
    
    def extract_tables(self, pdf_bytes: bytes) -> List[Dict[str, Any]]:
        """Extract all tables from PDF (critical for invoice line items)."""
        tables = []
        with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
            for page_num, page in enumerate(pdf.pages):
                page_tables = page.extract_tables()
                for table in page_tables:
                    # Clean up table cells
                    cleaned_table = [
                        [cell.strip() if cell else "" for cell in row]
                        for row in table if row
                    ]
                    if cleaned_table:
                        tables.append({
                            "page": page_num + 1,
                            "data": cleaned_table
                        })
        return tables
    
    def render_to_images(self, pdf_bytes: bytes, dpi: int = 150) -> List[bytes]:
        """Render PDF pages to PNG images for vision model fallback."""
        images = []
        with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
            for page in pdf.pages:
                # pdfplumber uses 72 DPI by default, scale accordingly
                img = page.to_image(resolution=dpi)
                img_bytes = io.BytesIO()
                # `page.to_image()` returns a `PageImage` wrapper; the underlying PIL image
                # is on `img.original`.
                img.original.save(img_bytes, format="PNG")
                images.append(img_bytes.getvalue())
        return images
    
    def process_full(self, pdf_bytes: bytes) -> Dict[str, Any]:
        """Full processing pipeline with automatic fallback decision."""
        # Extract text and assess quality
        extraction = self.extract(pdf_bytes)
        tables = self.extract_tables(pdf_bytes)
        
        result = {
            **extraction,
            "tables": tables,
            "tables_found": len(tables),
        }
        
        # If quality is poor, include rendered images for vision fallback
        if not extraction["quality"]["is_good"]:
            images = self.render_to_images(pdf_bytes, dpi=150)
            import base64
            result["images"] = [base64.b64encode(img).decode() for img in images]
            result["method"] = "vision"
            result["vision_reason"] = extraction["quality"]["issues"]
        
        return result
    
    def _assess_quality(self, text: str) -> Dict[str, Any]:
        """Assess text extraction quality with heuristics."""
        issues = []
        
        # Length check
        has_min_length = len(text) >= self.min_text_length
        if not has_min_length:
            issues.append("text_too_short")
        
        # Currency pattern check
        has_currency = bool(re.search(r'\d+[.,]\d{2}', text))
        if not has_currency:
            issues.append("no_currency_patterns")
        
        # Date pattern check
        has_date = bool(re.search(r'\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}', text))
        if not has_date:
            issues.append("no_date_patterns")
        
        # Invoice keywords check
        has_keywords = bool(re.search(r'invoice|total|amount|due|date|qty|quantity', text, re.I))
        if not has_keywords:
            issues.append("no_invoice_keywords")
        
        # Garbage ratio check
        non_printable = len(re.findall(r'[^\x20-\x7E\n\r]', text))
        garbage_ratio = non_printable / max(len(text), 1)
        has_low_garbage = garbage_ratio < self.garbage_threshold
        if not has_low_garbage:
            issues.append(f"high_garbage_ratio:{garbage_ratio:.2f}")
        
        # Calculate confidence score
        confidence = sum([
            0.25 if has_min_length else 0,
            0.25 if has_currency else 0,
            0.15 if has_date else 0,
            0.15 if has_keywords else 0,
            0.20 if has_low_garbage else 0,
        ])
        
        is_good = has_min_length and has_currency and (has_date or has_keywords) and has_low_garbage
        
        return {
            "is_good": is_good,
            "confidence": confidence,
            "issues": issues,
            "checks": {
                "has_min_length": has_min_length,
                "has_currency": has_currency,
                "has_date": has_date,
                "has_keywords": has_keywords,
                "has_low_garbage": has_low_garbage,
                "garbage_ratio": garbage_ratio
            }
        }
```

**Dockerfile:**
```dockerfile
# services/pdf-service-python/Dockerfile
FROM python:3.12-slim

WORKDIR /app

# Install system dependencies for pdfplumber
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

---

###### Option B: Rust PDF Microservice (Alternative)

**Why pdfium-render?**
- Apache-2.0 license (commercially safe)
- Chrome's battle-tested PDFium engine
- Superior performance for high-volume processing
- Excellent image rendering for vision fallback

**Important Limitation:** pdfium-render does not have built-in table extraction like pdfplumber. For invoice processing where line item tables are critical, **Option A (Python) is strongly recommended**. The Rust option is better suited for:
- High-volume text extraction where tables aren't critical
- Rendering PDFs to images for vision-based extraction (Tier 3)
- Performance-critical pipelines where you'll use AI for table understanding anyway

**Directory Structure:**
```
services/
└── pdf-service-rust/
    ├── Cargo.toml
    ├── Dockerfile
    └── src/
        └── main.rs
```

**Cargo.toml:**
```toml
[package]
name = "pdf-service"
version = "0.1.0"
edition = "2021"

[dependencies]
axum = "0.8"
tokio = { version = "1", features = ["full"] }
pdfium-render = "0.8"
image = "0.25"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
base64 = "0.22"
regex = "1.11"
tower-http = { version = "0.6", features = ["cors"] }
```

**src/main.rs:**
```rust
// services/pdf-service-rust/src/main.rs
use axum::{
    extract::Multipart,
    routing::{get, post},
    Json, Router,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use pdfium_render::prelude::*;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tower_http::cors::CorsLayer;

#[derive(Serialize)]
struct HealthResponse {
    status: String,
    service: String,
}

#[derive(Serialize)]
struct ExtractResponse {
    text: String,
    pages_text: Vec<String>,
    page_count: usize,
    quality: QualityAssessment,
    method: String,
}

#[derive(Serialize)]
struct QualityAssessment {
    is_good: bool,
    confidence: f64,
    issues: Vec<String>,
}

#[derive(Serialize)]
struct RenderResponse {
    images: Vec<String>, // base64 encoded
    page_count: usize,
    format: String,
    dpi: u32,
}

struct AppState {
    pdfium: Pdfium,
}

#[tokio::main]
async fn main() {
    // Initialize PDFium (download bindings or use system library)
    let pdfium = Pdfium::new(
        Pdfium::bind_to_library(Pdfium::pdfium_platform_library_name_at_path("./"))
            .or_else(|_| Pdfium::bind_to_system_library())
            .expect("Failed to bind to PDFium library"),
    );

    let state = Arc::new(AppState { pdfium });

    let app = Router::new()
        .route("/health", get(health))
        .route("/extract", post(extract_text))
        .route("/render", post(render_pages))
        .route("/process", post(process_pdf))
        .layer(CorsLayer::permissive())
        .with_state(state);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:3001").await.unwrap();
    println!("PDF Service (Rust) listening on port 3001");
    axum::serve(listener, app).await.unwrap();
}

async fn health() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "healthy".to_string(),
        service: "pdf-service-rust".to_string(),
    })
}

async fn extract_text(
    state: axum::extract::State<Arc<AppState>>,
    mut multipart: Multipart,
) -> Json<ExtractResponse> {
    let mut pdf_bytes = Vec::new();
    
    while let Some(field) = multipart.next_field().await.unwrap() {
        if field.name() == Some("file") {
            pdf_bytes = field.bytes().await.unwrap().to_vec();
        }
    }

    let document = state.pdfium.load_pdf_from_byte_slice(&pdf_bytes, None).unwrap();
    let mut pages_text = Vec::new();
    
    for page in document.pages().iter() {
        let text = page.text().unwrap().all();
        pages_text.push(text);
    }
    
    let full_text = pages_text.join("\n\n");
    let quality = assess_quality(&full_text);
    
    Json(ExtractResponse {
        text: full_text,
        pages_text,
        page_count: document.pages().len(),
        quality,
        method: "text".to_string(),
    })
}

async fn render_pages(
    state: axum::extract::State<Arc<AppState>>,
    mut multipart: Multipart,
) -> Json<RenderResponse> {
    let mut pdf_bytes = Vec::new();
    let dpi = 150u32;
    
    while let Some(field) = multipart.next_field().await.unwrap() {
        if field.name() == Some("file") {
            pdf_bytes = field.bytes().await.unwrap().to_vec();
        }
    }

    let document = state.pdfium.load_pdf_from_byte_slice(&pdf_bytes, None).unwrap();
    let mut images = Vec::new();
    
    let render_config = PdfRenderConfig::new()
        .set_target_width(2000)
        .set_maximum_height(3000);
    
    for page in document.pages().iter() {
        let bitmap = page.render_with_config(&render_config).unwrap();
        let img = bitmap.as_image();
        
        let mut png_bytes = Vec::new();
        img.write_to(&mut std::io::Cursor::new(&mut png_bytes), image::ImageFormat::Png).unwrap();
        
        images.push(STANDARD.encode(&png_bytes));
    }
    
    Json(RenderResponse {
        images,
        page_count: document.pages().len(),
        format: "png".to_string(),
        dpi,
    })
}

async fn process_pdf(
    state: axum::extract::State<Arc<AppState>>,
    mut multipart: Multipart,
) -> Json<serde_json::Value> {
    // NOTE: `Multipart` is a stream; you cannot read it twice.
    // Read the PDF bytes once, then run extraction + (optional) rendering using the same buffer.
    let mut pdf_bytes = Vec::new();
    while let Some(field) = multipart.next_field().await.unwrap() {
        if field.name() == Some("file") {
            pdf_bytes = field.bytes().await.unwrap().to_vec();
        }
    }

    // 1) Extract
    let document = state.pdfium.load_pdf_from_byte_slice(&pdf_bytes, None).unwrap();
    let mut pages_text = Vec::new();
    for page in document.pages().iter() {
        let text = page.text().unwrap().all();
        pages_text.push(text);
    }
    let full_text = pages_text.join("\n\n");
    let quality = assess_quality(&full_text);

    let mut result = serde_json::json!({
        "text": full_text,
        "pages_text": pages_text,
        "page_count": document.pages().len(),
        "quality": quality,
        "method": "text"
    });

    // 2) If poor quality, mark as vision-needed (rendering can be implemented similarly to `/render`).
    if !result["quality"]["is_good"].as_bool().unwrap_or(false) {
        result["method"] = serde_json::Value::String("vision".to_string());
        result["vision_reason"] = result["quality"]["issues"].clone();
    }

    Json(result)
}

fn assess_quality(text: &str) -> QualityAssessment {
    let mut issues = Vec::new();
    
    let has_min_length = text.len() >= 100;
    if !has_min_length {
        issues.push("text_too_short".to_string());
    }
    
    let has_currency = regex::Regex::new(r"\d+[.,]\d{2}").unwrap().is_match(text);
    if !has_currency {
        issues.push("no_currency_patterns".to_string());
    }
    
    let has_date = regex::Regex::new(r"\d{1,2}[/\-\.]\d{1,2}[/\-\.]\d{2,4}").unwrap().is_match(text);
    if !has_date {
        issues.push("no_date_patterns".to_string());
    }
    
    let has_keywords = regex::Regex::new(r"(?i)invoice|total|amount|due|date|qty|quantity").unwrap().is_match(text);
    if !has_keywords {
        issues.push("no_invoice_keywords".to_string());
    }
    
    let confidence = [
        if has_min_length { 0.25 } else { 0.0 },
        if has_currency { 0.25 } else { 0.0 },
        if has_date { 0.15 } else { 0.0 },
        if has_keywords { 0.15 } else { 0.0 },
        0.20, // Assume low garbage for Rust extraction
    ].iter().sum();
    
    let is_good = has_min_length && has_currency && (has_date || has_keywords);
    
    QualityAssessment {
        is_good,
        confidence,
        issues,
    }
}
```

**Dockerfile:**
```dockerfile
# services/pdf-service-rust/Dockerfile
FROM rust:1.83-slim as builder

WORKDIR /app

# Install PDFium dependencies
RUN apt-get update && apt-get install -y \
    wget \
    && rm -rf /var/lib/apt/lists/*

# Download PDFium binary
RUN wget -q https://github.com/ArtifexSoftware/pdfium-binaries/releases/latest/download/pdfium-linux-x64.tgz \
    && tar -xzf pdfium-linux-x64.tgz \
    && rm pdfium-linux-x64.tgz

COPY Cargo.toml Cargo.lock ./
COPY src ./src

RUN cargo build --release

FROM debian:bookworm-slim

WORKDIR /app

RUN apt-get update && apt-get install -y \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/pdf-service .
COPY --from=builder /app/lib/libpdfium.so ./

ENV LD_LIBRARY_PATH=/app

EXPOSE 3001

CMD ["./pdf-service"]
```

---

###### TypeScript Client for PDF Microservice

The main TypeScript backend calls the PDF microservice via HTTP:

```typescript
// apps/api/src/lib/pdf-service-client.ts

interface PDFProcessingResult {
  text: string;
  pages_text: string[];
  page_count: number;
  quality: {
    is_good: boolean;
    confidence: number;
    issues: string[];
  };
  tables?: Array<{ page: number; data: string[][] }>;
  images?: string[]; // base64 encoded, only if vision fallback needed
  method: 'text' | 'vision';
  vision_reason?: string[];
}

interface PDFServiceClient {
  extract(buffer: Buffer): Promise<PDFProcessingResult>;
  render(buffer: Buffer, dpi?: number): Promise<{ images: string[]; page_count: number }>;
  extractTables(buffer: Buffer): Promise<{ tables: Array<{ page: number; data: string[][] }> }>;
  process(buffer: Buffer): Promise<PDFProcessingResult>;
}

export function createPDFServiceClient(baseUrl: string): PDFServiceClient {
  const serviceUrl = baseUrl || process.env.PDF_SERVICE_URL || 'http://localhost:3001';

  async function sendPDF(endpoint: string, buffer: Buffer, extraParams?: Record<string, string>) {
    const formData = new FormData();
    formData.append('file', new Blob([buffer], { type: 'application/pdf' }), 'document.pdf');
    
    if (extraParams) {
      for (const [key, value] of Object.entries(extraParams)) {
        formData.append(key, value);
      }
    }

    const response = await fetch(`${serviceUrl}${endpoint}`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`PDF service error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  return {
    async extract(buffer: Buffer): Promise<PDFProcessingResult> {
      return sendPDF('/extract', buffer);
    },

    async render(buffer: Buffer, dpi = 150) {
      return sendPDF('/render', buffer, { dpi: String(dpi) });
    },

    async extractTables(buffer: Buffer) {
      return sendPDF('/tables', buffer);
    },

    async process(buffer: Buffer): Promise<PDFProcessingResult> {
      return sendPDF('/process', buffer);
    },
  };
}

// Singleton instance
let pdfClient: PDFServiceClient | null = null;

export function getPDFServiceClient(): PDFServiceClient {
  if (!pdfClient) {
    pdfClient = createPDFServiceClient(process.env.PDF_SERVICE_URL || 'http://localhost:3001');
  }
  return pdfClient;
}
```

**Usage in Invoice Processing:**

```typescript
// apps/api/src/services/invoice.service.ts
import { getPDFServiceClient } from '../lib/pdf-service-client';
import { createAIServices } from '../lib/ai';

export async function processInvoicePDF(buffer: Buffer) {
  const pdfClient = getPDFServiceClient();
  const aiServices = createAIServices();
  
  // Step 1: Extract text and tables from PDF microservice
  const pdfResult = await pdfClient.process(buffer);
  
  // Step 2: Prepare content for AI extraction
  let extractionContent: string;
  
  if (pdfResult.method === 'text' && pdfResult.quality.is_good) {
    // Good text extraction - use text + tables
    extractionContent = pdfResult.text;
    if (pdfResult.tables && pdfResult.tables.length > 0) {
      extractionContent += '\n\n--- EXTRACTED TABLES ---\n';
      for (const table of pdfResult.tables) {
        extractionContent += `\nPage ${table.page}:\n`;
        extractionContent += table.data.map(row => row.join(' | ')).join('\n');
      }
    }
    
    // Use text-based extraction
    return aiServices.extraction.extractStructured(
      `Extract invoice data from the following text:\n\n${extractionContent}`,
      invoiceSchema,
      EXTRACTION_SYSTEM_PROMPT
    );
  } else {
    // Poor text quality - use vision extraction
    // Images are base64 encoded in pdfResult.images
    return extractWithVision(aiServices, pdfResult);
  }
}
```

---

###### Docker Compose for Development

```yaml
# docker-compose.yml
version: '3.8'

services:
  # Option A: Python PDF Service
  pdf-service:
    build: ./services/pdf-service-python
    ports:
      - "3001:3001"
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3001/health"]
      interval: 10s
      timeout: 5s
      retries: 3

  # Main API (TypeScript)
  api:
    build: ./apps/api
    ports:
      - "3000:3000"
    environment:
      - PDF_SERVICE_URL=http://pdf-service:3001
      - DATABASE_URL=postgres://postgres:postgres@db:5432/involens
    depends_on:
      pdf-service:
        condition: service_healthy
      db:
        condition: service_healthy

  # Database
  db:
    image: pgvector/pgvector:pg17
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: involens
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  pgdata:
```

---

###### Environment Variables for PDF Service

```env
# .env
# PDF Microservice
PDF_SERVICE_URL=http://localhost:3001

# For production, use internal Docker network URL:
# PDF_SERVICE_URL=http://pdf-service:3001
```

##### Vision-Based Extraction with Provider-Agnostic Client

```typescript
// apps/api/src/services/extraction.service.ts
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateObject } from 'ai';
import { invoiceSchema } from '../types/invoice-schema';
import { processPDF, type PDFProcessingResult } from './pdf.service';

export async function extractInvoiceData(
  pdfBuffer: Buffer,
  aiServices: AIServices
) {
  const pdfResult = await processPDF(pdfBuffer);

  if (pdfResult.method === 'text') {
    // Use text-based extraction
    return aiServices.extraction.extractStructured(
      `Extract invoice data from the following text:\n\n${pdfResult.text}`,
      invoiceSchema,
      EXTRACTION_SYSTEM_PROMPT
    );
  }

  // Vision-based extraction (if model supports it)
  // Note: Requires vision-capable model like GPT-4o, Claude 3, Gemini, etc.
  const provider = createOpenAICompatible({
    name: 'vision-provider',
    baseURL: process.env.EXTRACTION_BASE_URL!,
    apiKey: process.env.EXTRACTION_API_KEY!,
  });

  const model = provider.chatModel(process.env.EXTRACTION_MODEL!);

  // Build multimodal content with images
  const imageContents = pdfResult.images!.map((img, i) => ({
    type: 'image' as const,
    image: img, // Buffer or base64
    mimeType: 'image/png' as const,
  }));

  const result = await generateObject({
    model,
    schema: invoiceSchema,
    messages: [
      {
        role: 'system',
        content: EXTRACTION_SYSTEM_PROMPT,
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Extract all invoice data from these invoice page images:' },
          ...imageContents,
          // Include any extracted text as supplementary context
          ...(pdfResult.text ? [{ type: 'text' as const, text: `\n\nSupplementary OCR text:\n${pdfResult.text}` }] : []),
        ],
      },
    ],
  });

  return result.object;
}
```

#### AI SDK Comparison

| SDK | Features | Best For |
|-----|----------|----------|
| **Vercel AI SDK 6.x** | Streaming, tool calling, structured output, multiple providers | Production apps |
| **@ai-sdk/openai-compatible** | Connect to any OpenAI-compatible API | Provider-agnostic apps |
| **LangChain.js** | Chains, agents, RAG | Complex AI workflows |
| **OpenAI SDK** | Direct API access | Simple integrations |

**Recommendation**: Vercel AI SDK 6.x with `@ai-sdk/openai-compatible` for true provider-agnostic design. This package allows connecting to any OpenAI-compatible endpoint (Kimi, Qwen, vLLM, Ollama, etc.) with a single unified interface.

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
- **DB layer**: `Kysely` (type-safe query builder) + `postgres` (`postgres.js`) driver

**Why `Kysely` here (based on the example invoices):**
- You’ll need **hand-tuned SQL** for `pgvector` similarity, hybrid retrieval, reranking logs, and audit trails.
- Several invoices have **multi-page** layouts (e.g., `beautysystems-invoice-reprints-2026-01-02-51p.pdf`) and very repetitive boilerplate, so retrieval queries will rely on CTEs/ranking expressions.
- At least one invoice shows **text-extraction fragility** (`henkel-invoice-1122771278.pdf` produced a `Fields array` error in `pdftotext`), which increases the value of having a DB layer that stays close to SQL for debugging provenance and storage.

#### Vector Storage for Embeddings (implemented)

Use **PostgreSQL + `pgvector`** for embeddings.

Why this is the right fit for InvoLens:
- Retrieval needs heavy **metadata filtering + joins** (workspace, supplier, invoice date/status) and strong auditability.
- Keeping chunks, embeddings, and accounting data in one DB simplifies operations and makes provenance/citations easy.
- You can still scale meaningfully by tuning `pgvector` indexes and retrieval params (candidate pool + rerank), without adding another datastore.

#### Database Schema Considerations

```sql
-- Core tables needed

-- Multi-tenant-ready foundation (MVP can run single-tenant)
- workspaces (id, name, created_at)
- workspace_members (id, workspace_id, user_id, role)

-- Document storage & provenance
- documents (id, workspace_id, filename, sha256, mime, size_bytes, page_count, storage_path, created_at)

-- Core accounting objects
- suppliers (id, workspace_id, name, normalized_name, metadata)
- invoices (id, workspace_id, supplier_id, document_id, status, created_at)
- line_items (id, invoice_id, description, quantity, unit_price, total, category)

-- Extraction / review / auditability
- extraction_runs (id, invoice_id, provider, model, prompt_version, temperature, latency_ms, token_usage, cost_estimate, raw_response, created_at)
- invoice_field_sources (id, invoice_id, field_path, document_page, chunk_id, snippet, bbox_json, created_at)
- audit_log (id, workspace_id, actor_id, entity_type, entity_id, action, before_json, after_json, created_at)

-- RAG: keep chunks separate from embeddings so you can re-embed
- invoice_chunks (id, invoice_id, document_id, page, chunk_index, chunk_text, chunk_hash)
- invoice_embeddings (id, chunk_id, embedding_model, embedding_dims, embedding_provider, embedding)

-- Optional but extremely useful for debugging quality
- retrieval_logs (id, conversation_id, query, filters_json, candidates_json, rerank_model, selected_chunks_json, created_at)
```

##### Important: embedding dimensions must be treated as configurable

`pgvector` requires a fixed dimension per vector column. To stay provider-agnostic:
- **MVP recommendation**: enforce **one embedding model per workspace** (and therefore one dimension per workspace). Store `embedding_model` + `embedding_dims` in workspace config.
- **This project choice**: default to **`4096`** dims for `Qwen3-Embedding-8B` because semantic quality is a top priority, and the model supports user-defined output dimensions up to `4096`.
- If you ever need multiple embedding dimensions simultaneously, you’ll need either separate embedding tables per dimension or a different storage strategy.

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

##### Extraction quality: two-phase approach (recommended)

1. **Model extraction into a strict schema**
   - Use a strict schema (e.g., `Zod` / JSON Schema) aligned with your DB and CSV export.
   - Require core fields: invoice number, supplier, invoice date, totals, currency, and line items.

2. **Deterministic validation + reconciliation**
   - Validate math: `sum(line_items) + tax + shipping - discount ≈ total` (tolerance for rounding).
   - Validate dates, currency, and duplicates.
   - If inconsistencies exist, mark `needs_review` and optionally run a targeted second pass that only re-extracts disputed fields.

##### User-facing “quality” toggles (recommended)

To keep the app **simple for non-technical users** while still allowing “best possible” results when needed, expose a small set of toggles under an **Advanced** accordion (or during export).

**Toggle A — Bundle PDF handling: `Split multiple invoices inside one PDF`**
- **Default**: `ON` (recommended)
- **ON behavior**: detect invoice boundaries in multi-invoice PDFs (reprints/bundles) and create **one `invoice_id` per detected invoice**.
  - Better UX: users browse “invoices”, not page ranges.
  - Better quality: extraction + reconciliation per invoice segment.
  - Better retrieval: chunks/embeddings don’t mix different invoices.
- **OFF behavior**: treat the PDF as a single invoice record.
  - Simpler ingestion in edge cases where segmentation is unreliable.
  - Useful as a fallback for weird PDFs.

**Toggle B — Output mode: `Fast (simple)` vs `Highest accuracy (tables + reconciliation)`**
- **Default**: `Highest accuracy` (recommended for this product)

`Fast (simple)` (good for quick previews)
- Prefer text-first extraction; skip expensive fallbacks when confidence is “good enough”.
- Store extracted results as JSON + citations, but keep validation lighter.
- CSV export may be “best effort” for line items.

`Highest accuracy (tables + reconciliation)` (recommended for production exports)
- Always attempt table-aware extraction for line items.
- Run strict deterministic validation + reconciliation; if it fails, mark `needs_review`.
- Use vision fallback more aggressively for scanned/low-quality pages.
- Persist **structured `line_items` rows** in the DB (typed numeric fields) and keep RAG chunks primarily for **search + citations**.

**Important implementation note:** even when `Fast (simple)` is selected, keep the internal architecture compatible with the high-accuracy path (same schema, same provenance tables). That way you can “re-run with higher accuracy” later without changing how invoices are stored.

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

##### Chat modes (visible toggle)
Provide a **visible mode toggle** in the chat UI:
- `Invoice-grounded (High trust)`
- `General help`

**Mode behavior (policy):**
- In both modes, **any invoice-specific numeric/date/ID/count claim requires citations** to invoice(s) and page/chunk.
- `Invoice-grounded (High trust)`: answer using only retrieved invoice context + structured DB fields. If you can’t cite it, you must not claim it.
- `General help`: may answer conceptual/how-to questions using general knowledge, but must not assert invoice facts without citations.

**When citations are missing:**
1. Ask **one clarification question** first (pick the most likely missing discriminator): supplier, date range, invoice number, or document name.
2. Retry retrieval.
3. If still no supported context, refuse the invoice-specific claim and explain what’s missing (and suggest next steps).

##### Retrieval pipeline (RAG) with reranking (recommended)

Reranking is critical for invoices because many chunks are semantically similar (addresses, totals blocks, footer text). Use:

1. **Query understanding (lightweight)**
   - Extract optional filters from the user query: supplier, date range, invoice number, currency, status.

2. **Candidate retrieval**
   - MVP: vector search top `N` (e.g., 50).
   - Better: hybrid retrieval (Postgres FTS / BM25-like + vector) and union results.

3. **Rerank**
   - Rerank top `N` with `Qwen3-Reranker-8B` → keep top `K` (e.g., 8–12).

4. **Answer with citations**
   - Provide chunks + structured DB fields to the chat model.
   - Enforce the citations policy for any invoice-specific numeric/date/ID/count claims.

##### Chunking strategy (implemented) — invoices are structure-first

Invoices are semi-structured, so the default chunking strategy should be **region/structure-first** (page/blocks/tables), with a token-based fallback only when needed.

**Primary goals**
- High recall for “find the right invoice” queries
- High precision for citations (tight snippets: totals block, a single line item row)
- Stable boundaries for dedupe + re-embedding
- Table-aware handling for line items

###### Chunk types to generate (per invoice)

1) `page_text` (1 per page)
- Cleaned extracted text for that page.
- Best for broad recall (PO number, terms, vendor name, invoice number).

2) `header` (0–1 per invoice, plus optional per-page if needed)
- Vendor/buyer blocks, invoice identifiers, dates, terms.

3) `totals` (0–1 per invoice, sometimes per page)
- Subtotal, tax, total, balance due, currency.
- Keep this chunk small to keep citations unambiguous.

4) `line_items_group` (table-aware)
- Extract detected tables and chunk **by rows**.
- Repeat the table header row in every chunk.
- Start with **10–20 rows per chunk**.

5) `line_item_row` (optional, quality-first)
- When `Highest accuracy` is enabled, optionally embed **one row per chunk** for maximum precision (“find the line item containing …”).
- This increases chunk count, but it improves retrieval + citations for dense invoices.

6) `remittance` (0–1 per invoice)
- Remit-to address, bank/ACH/wire details, payment instructions.

###### Table chunk formatting (stable text rendering)

When embedding line items as text, render rows into a consistent, readable format:

```text
LINE ITEMS (page 2)
Columns: SKU | Description | Qty | Unit | Unit Price | Line Total
- 12345 | Shampoo 500ml | 2 | ea | 8.99 | 17.98
- 67890 | Conditioner 500ml | 1 | ea | 9.49 | 9.49
```

Rules:
- Keep each row intact (don’t split across chunks).
- Keep column order stable.
- Preserve important symbols (currency, %, negative signs).

###### Fallback token chunking (only when structure detection fails)

If text extraction is good but blocks/tables can’t be reliably segmented:
- Target chunk size: **350–700 tokens**
- Overlap: **60–120 tokens**

Prefer splitting on natural boundaries before token limits:
- page boundaries
- double newlines (`\n\n`)
- headings/labels (`INVOICE`, `TOTAL`, `REMIT TO`, `TERMS`)
- table-like runs (multiple aligned spaces)

###### Add lightweight context headers before embedding (high leverage)

Prepend a small, consistent header to each chunk before embedding:

```text
VENDOR: <normalized vendor name>
DOC: <original filename>
INVOICE_ID: <uuid>
INVOICE_NUMBER: <if known>
PAGE: <page number>
SECTION: <chunk_type>
---
<chunk text>
```

This substantially improves matching for short entity-like queries (invoice numbers, vendor names, PO, terms).

###### Bundle PDFs (multi-invoice in one file)

Default behavior (Toggle A `ON`): detect invoice boundaries and create **one `invoice_id` per detected invoice**.

Boundary signals to use:
- repeated `Invoice #` / `Invoice Number` / `INV-` patterns
- `CUSTOMER INVOICE` / `SALES INVOICE` / `TAX INVOICE` headers
- `ORDER NUMBER` / `ORDER NO` / `FOR ORDER NUMBER` patterns
- presence of `Bill To` / `Ship To` / `Remit To` / `Sold To`
- totals blocks resetting (new `TOTAL` / `AMOUNT DUE` / `BALANCE`)
- page headers changing (different company name, date, or invoice number)
- `PAGE: 1 OF` pattern (indicates start of new document)

Store segmentation metadata on the invoice:
- `source_document_id`
- `page_start`, `page_end`
- optional `sub_document_index`

##### pgvector indexing defaults (implemented)

Because this project commits to `PostgreSQL + pgvector`, set clear initial defaults you’ll actually implement:

- Use `HNSW` for the `invoice_embeddings.embedding` index for low-latency similarity search.
- Query shape: apply metadata filters first (workspace/supplier/date/status) → vector search to a candidate pool (e.g. `50`) → rerank to `8–12`.
- Keep embeddings in a separate table so you can re-embed without rewriting chunks.

Example index (migration snippet):

```sql
-- HNSW index on embeddings
create index invoice_embeddings_embedding_hnsw
  on invoice_embeddings
  using hnsw (embedding vector_cosine_ops)
  with (m = 16, ef_construction = 128);

-- Common filter indexes (adjust to your query patterns)
create index invoices_workspace_date_idx on invoices (workspace_id, invoice_date);
create index invoices_supplier_idx on invoices (workspace_id, supplier_id);
```

##### RAG Pipeline Implementation with Reranking

```typescript
// apps/api/src/services/rag.service.ts
import { sql } from 'kysely';
import { db } from '../db';
import type { AIServices } from '../lib/ai';

interface RetrievalOptions {
  query: string;
  topK?: number;           // Final number of chunks to return (default: 8)
  candidatePool?: number;  // Initial retrieval pool size (default: 50)
  filters?: {
    supplierId?: string;
    dateFrom?: Date;
    dateTo?: Date;
    invoiceId?: string;
  };
}

interface RetrievedChunk {
  chunkId: string;
  invoiceId: string;
  text: string;
  page: number | null;
  relevanceScore: number;
  invoiceNumber?: string;
  supplierName?: string;
}

export async function retrieveWithReranking(
  aiServices: AIServices,
  options: RetrievalOptions
): Promise<RetrievedChunk[]> {
  const { query, topK = 8, candidatePool = 50, filters } = options;

  // Step 1: Generate query embedding
  const queryEmbedding = await aiServices.embedding.embedText(query);

  // Step 2: Vector search for candidate chunks
  let q = db
    .selectFrom('invoice_chunks')
    .innerJoin('invoice_embeddings', 'invoice_embeddings.chunk_id', 'invoice_chunks.id')
    .innerJoin('invoices', 'invoices.id', 'invoice_chunks.invoice_id')
    .select(({ ref }) => [
      'invoice_chunks.id as chunkId',
      'invoice_chunks.invoice_id as invoiceId',
      'invoice_chunks.chunk_text as text',
      'invoice_chunks.page as page',
      sql<number>`1 - (${ref('invoice_embeddings.embedding')} <=> ${sql.val(JSON.stringify(queryEmbedding))}::vector)`.as('similarity'),
    ]);

  if (filters?.supplierId) q = q.where('invoices.supplier_id', '=', filters.supplierId);
  if (filters?.dateFrom) q = q.where('invoices.invoice_date', '>=', filters.dateFrom);
  if (filters?.dateTo) q = q.where('invoices.invoice_date', '<=', filters.dateTo);
  if (filters?.invoiceId) q = q.where('invoice_chunks.invoice_id', '=', filters.invoiceId);

  const candidates = await q
    .orderBy('similarity', 'desc')
    .limit(candidatePool)
    .execute();

  if (candidates.length === 0) {
    return [];
  }

  // Step 3: Rerank candidates using Qwen3-Reranker
  const reranked = await aiServices.reranker.rerank(
    query,
    candidates.map(c => c.text),
    topK
  );

  // Step 4: Map reranked results back to full chunk data
  const results: RetrievedChunk[] = reranked.map(r => {
    const candidate = candidates[r.index];
    return {
      chunkId: candidate.chunkId,
      invoiceId: candidate.invoiceId,
      text: candidate.text,
      page: candidate.page,
      relevanceScore: r.relevanceScore,
    };
  });

  // Step 5: Enrich with invoice metadata for citations
  const enrichedResults = await Promise.all(
    results.map(async (chunk) => {
      // Kysely-style enrichment (avoid ORM-specific helpers like `findFirst`).
      // Extract invoiceNumber from JSONB if you store it in `extracted_data`.
      const invoice = await db
        .selectFrom('invoices')
        .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
        .select(({ ref }) => [
          'invoices.id as invoiceId',
          sql<string | null>`(${ref('invoices.extracted_data')}->>'invoiceNumber')`.as('invoiceNumber'),
          'suppliers.name as supplierName',
        ])
        .where('invoices.id', '=', chunk.invoiceId)
        .executeTakeFirst();
      return {
        ...chunk,
        invoiceNumber: invoice?.invoiceNumber ?? undefined,
        supplierName: invoice?.supplierName ?? undefined,
      };
    })
  );

  return enrichedResults;
}

// Chat service using RAG
export async function chatWithInvoices(
  aiServices: AIServices,
  userMessage: string,
  conversationHistory: { role: 'user' | 'assistant'; content: string }[],
  mode: 'invoice-grounded' | 'general-help' = 'invoice-grounded'
): Promise<{ response: string; sources: RetrievedChunk[] }> {
  // Retrieve relevant chunks
  const chunks = await retrieveWithReranking(aiServices, {
    query: userMessage,
    topK: 10,
    candidatePool: 50,
  });

  // Build context from chunks
  const context = chunks
    .map((c, i) => `[Source ${i + 1}] Invoice: ${c.invoiceNumber || c.invoiceId}, Page: ${c.page || 'N/A'}\n${c.text}`)
    .join('\n\n---\n\n');

  const systemPrompt = mode === 'invoice-grounded'
    ? `You are InvoLens AI. Answer ONLY based on the provided invoice context. 
       For any numeric, date, or ID claims, you MUST cite the source (e.g., [Source 1]).
       If the context doesn't contain the answer, say so clearly.`
    : `You are InvoLens AI. You may answer general questions, but for any invoice-specific 
       claims (numbers, dates, IDs), you MUST cite sources from the provided context.`;

  const result = await aiServices.chat.chat([
    { role: 'system', content: systemPrompt },
    ...conversationHistory,
    { 
      role: 'user', 
      content: `Context:\n${context}\n\n---\n\nUser question: ${userMessage}` 
    },
  ]);

  return {
    response: result.text,
    sources: chunks,
  };
}
```

#### 6. Automated Issue/Trend Detection
- Duplicate invoice detection
- Price variance alerts
- Missing information flags
- Spending trend analysis
- Unusual charge detection

##### High-leverage detection features to prioritize

1. **Vendor normalization + dedupe**
   - Merge variants like “ACME Ltd.” vs “ACME Limited”.
2. **Duplicate invoice detection**
   - Use fuzzy keys: supplier + invoice number + date + total + file hash.
3. **Price variance tracking per item**
   - Detect drift in unit prices over time for frequently purchased items.
4. **Recurring/subscription detection**
   - Identify repeating invoices and expected totals.
5. **Outlier detection**
   - Flag invoices with totals unusually high/low vs supplier history.
6. **Compliance/document completeness flags**
   - Missing PO, missing VAT/tax ID, missing payment terms, missing supplier address.
7. **Multi-currency handling**
   - Store original currency; optionally support FX conversion at export/report time.
8. **Rules engine (simple)**
   - User-defined rules: “flag invoices over $X from supplier Y”, “flag bank detail changes”, etc.
9. **Explainability UI**
   - For key fields, show the source snippet (and page) that produced the value.

### MVP Architecture (UPDATED v1.4)

**Note**: PDF quality is critical for MVP. The architecture uses a **simplified two-tier PDF extraction strategy** - unpdf for all text-based PDFs, vision fallback only for scanned documents. No microservice needed for text extraction.

```
┌─────────────────────────────────────────────────────────────────────┐
│                       Frontend (SvelteKit 2.50 + Svelte 5)          │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐  │
│  │  Upload  │ │ Invoice  │ │   Chat   │ │  Export  │ │Dashboard │  │
│  │  Zone    │ │  List    │ │Interface │ │  Panel   │ │ /Trends  │  │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        API Layer (Hono 4.11 + Bun 1.3)              │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐  │
│  │  Upload  │ │ Invoice  │ │   Chat   │ │  Export  │ │Analytics │  │
│  │  Routes  │ │  Routes  │ │  Routes  │ │  Routes  │ │  Routes  │  │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘  │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │              Two-Tier PDF Extraction (v1.4)                  │   │
│  │  ┌─────────────────────────┐    ┌────────────────────────┐  │   │
│  │  │ Tier 1: unpdf (PRIMARY) │───▶│ Tier 2: Vision Fallback│  │   │
│  │  │ ~8ms, in-process, MIT   │    │ (scanned PDFs only)    │  │   │
│  │  │ ALL text-based PDFs     │    │ pdfplumber → AI vision │  │   │
│  │  └─────────────────────────┘    └────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                                    │
          ┌─────────────────────────┼─────────────────────────┐
          ▼                         ▼                         ▼
┌──────────────────┐ ┌────────────────────────────┐ ┌──────────────────┐
│ Vision Renderer  │ │   AI Service (Provider-    │ │   Data Service   │
│ (scanned only)   │ │      Agnostic Layer)       │ │  ┌────────────┐  │
│  ┌────────────┐  │ │  ┌──────────────────────┐  │ │  │ Kysely     │  │
│  │ Python +   │  │ │  │ @ai-sdk/openai-      │  │ │  │   + SQL    │  │
│  │ pdfplumber │  │ │  │    compatible        │  │ │  └────────────┘  │
│  │ (MIT) ✅   │  │ │  └──────────────────────┘  │ │  ┌────────────┐  │
│  │ /render    │  │ │  ┌────────┐ ┌───────────┐  │ │  │ PostgreSQL │  │
│  │ endpoint   │  │ │  │  Chat  │ │ Embedding │  │ │  │ + pgvector │  │
│  └────────────┘  │ │  │ Client │ │  Client   │  │ │  └────────────┘  │
│  Optional:       │ │  └────────┘ └───────────┘  │ │                  │
│  Only needed for │ │  ┌────────┐ ┌───────────┐  │ │                  │
│  scanned PDFs    │ │  │Extract │ │ Reranker  │  │ │                  │
│                  │ │  │ Client │ │  Client   │  │ │                  │
│                  │ │  └────────┘ └───────────┘  │ │                  │
└──────────────────┘ └────────────────────────────┘ └──────────────────┘
                                    │
                     ┌──────────────┼──────────────┐
                     ▼              ▼              ▼
              ┌───────────┐ ┌───────────┐ ┌───────────┐
              │  Kimi K2.5│ │Qwen3-Emb  │ │Qwen3-Rer  │
              │  (Chat)   │ │(Embedding)│ │(Reranker) │
              └───────────┘ └───────────┘ └───────────┘
                     │              │              │
                     └──────────────┴──────────────┘
                                    │
                     Any OpenAI-Compatible Provider
                     (OpenAI, Anthropic, Ollama, vLLM, etc.)
```

### Data Flow (UPDATED v1.4)

```
PDF Upload
     │
     ▼
┌─────────────────────────────────────────────────────────┐
│              Two-Tier PDF Extraction (v1.4)              │
│  ┌─────────────────────────────────────────────────┐    │
│  │ Tier 1: unpdf (PRIMARY - ALL text-based PDFs)   │    │
│  │   - Text extraction via PDF.js (~8ms)           │    │
│  │   - Quality assessment (length, patterns)       │    │
│  │   - If text extracted → send to AI for parsing  │    │
│  └─────────────────────────────────────────────────┘    │
│                         │ (scanned/image PDF only)      │
│                         ▼                               │
│  ┌─────────────────────────────────────────────────┐    │
│  │ Tier 2: Vision Extraction (scanned PDFs only)   │    │
│  │   - Render PDF to images (pdfplumber/pypdf)     │    │
│  │   - Send to vision-capable AI model             │    │
│  │   - Handles scanned documents                   │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
     │
     ▼
AI Extraction (structured data via Zod schema)
  - Raw text → Kimi K2.5 → structured invoice data
  - AI handles table parsing (more reliable than libraries)
     │
     ▼
Validation (math reconciliation, required fields)
     │
     ▼
Storage (PostgreSQL + pgvector)
     │
     ├──▶ Embedding Generation (async)
     │         │
     │         ▼
     │    Vector Storage (pgvector)
     │         │
     │         ▼
     │    Available for Chat/Search (RAG + Reranking)
     │
     └──▶ Available for Export/Analytics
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
│   └── api/                          # Hono backend (TypeScript)
│       ├── src/
│       │   ├── routes/
│       │   │   ├── invoices.ts
│       │   │   ├── upload.ts
│       │   │   ├── chat.ts
│       │   │   └── export.ts
│       │   ├── services/
│       │   │   ├── invoice.service.ts
│       │   │   ├── ai.service.ts
│       │   │   ├── extraction.service.ts
│       │   │   └── export.service.ts
│       │   ├── db/
│       │   │   ├── types.ts          # Kysely DB types (generated or hand-written)
│       │   │   ├── migrations/
│       │   │   └── index.ts
│       │   ├── lib/
│       │   │   ├── ai/
│       │   │   │   ├── clients/
│       │   │   │   │   ├── chat-client.ts
│       │   │   │   │   ├── embedding-client.ts
│       │   │   │   │   └── reranker-client.ts
│       │   │   │   ├── prompts.ts
│       │   │   │   └── index.ts
│       │   │   ├── pdf-service-client.ts  # Client for PDF microservice
│       │   │   └── utils/
│       │   ├── types/
│       │   │   └── invoice.ts
│       │   └── index.ts              # Entry point
│       ├── Dockerfile
│       ├── package.json
│       └── tsconfig.json
│
├── services/
│   ├── pdf-service-python/           # Option A: Python PDF microservice (recommended)
│   │   ├── main.py                   # FastAPI entry point
│   │   ├── pdf_processor.py          # Core PDF processing logic
│   │   ├── requirements.txt
│   │   └── Dockerfile
│   │
│   └── pdf-service-rust/             # Option B: Rust PDF microservice (alternative)
│       ├── src/
│       │   └── main.rs               # Axum entry point
│       ├── Cargo.toml
│       └── Dockerfile
│
├── packages/
│   └── shared/                       # Shared types and utilities
│       ├── src/
│       │   ├── types/
│       │   │   └── invoice.ts
│       │   ├── schemas/
│       │   │   └── invoice.ts        # Zod schemas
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
    "@sveltejs/kit": "^2.50.0",
    "svelte": "^5.49.0",
    "bits-ui": "^2.15.0",
    "tailwind-variants": "^0.3.0",
    "clsx": "^2.1.0",
    "tailwind-merge": "^3.0.0",
    "lucide-svelte": "^0.563.0",
    "mode-watcher": "^0.5.0"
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
    "pdf-parse": "^2.4.0",
    "unpdf": "^1.4.0",
    "pdfjs-dist": "^5.4.0",
    "sharp": "^0.34.0",
    "nanoid": "^5.1.0",
    "date-fns": "^4.1.0"
  },
  "devDependencies": {
    "kysely-codegen": "^0.18.0",
    "@types/bun": "^1.3.0",
    "typescript": "^5.8.0"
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

#### Database schema + `Kysely` types

With `Kysely`, treat the database schema as **SQL-first** (migrations), and keep TypeScript types in sync either by:
- generating DB types (recommended) with `kysely-codegen`, or
- maintaining them manually for a small schema.

##### SQL (migration example)

```sql
-- apps/api/src/db/migrations/001_init.sql

-- Enable pgvector
create extension if not exists vector;

create type invoice_status as enum ('uploaded', 'processing', 'extracted', 'failed', 'needs_review');
create type payment_status as enum ('pending', 'paid', 'overdue', 'cancelled');

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  name text not null,
  normalized_name text not null,
  email text,
  phone text,
  address jsonb,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  filename text not null,
  sha256 text not null,
  mime text not null,
  size_bytes int not null,
  page_count int,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table invoices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  supplier_id uuid references suppliers(id),
  document_id uuid not null references documents(id),
  status invoice_status not null default 'uploaded',
  payment_status payment_status default 'pending',
  extracted_data jsonb,
  raw_text text,
  confidence real,
  field_confidences jsonb,
  summary text,
  ai_model text,
  invoice_date timestamptz,
  due_date timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table invoice_chunks (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id),
  document_id uuid not null references documents(id),
  page int,
  chunk_index int not null,
  chunk_text text not null,
  chunk_hash text not null,
  created_at timestamptz not null default now()
);

-- IMPORTANT: `vector(N)` requires a fixed dimension.
-- If using Qwen3-Embedding-8B with a chosen output dim of 4096, this should be `vector(4096)`.
create table invoice_embeddings (
  id uuid primary key default gen_random_uuid(),
  chunk_id uuid not null references invoice_chunks(id),
  embedding_provider text not null,
  embedding_model text not null,
  embedding_dims int not null,
  embedding vector(4096) not null,
  created_at timestamptz not null default now()
);
```

##### `Kysely` DB types (simplified)

```typescript
// apps/api/src/db/types.ts
// (Generate this with `kysely-codegen` in real projects.)

export type InvoiceStatus = 'uploaded' | 'processing' | 'extracted' | 'failed' | 'needs_review';
export type PaymentStatus = 'pending' | 'paid' | 'overdue' | 'cancelled';

export interface DB {
  suppliers: {
    id: string;
    workspace_id: string;
    name: string;
    normalized_name: string;
    email: string | null;
    phone: string | null;
    address: unknown | null;
    metadata: unknown | null;
    created_at: Date;
    updated_at: Date;
  };

  invoices: {
    id: string;
    workspace_id: string;
    supplier_id: string | null;
    document_id: string;
    status: InvoiceStatus;
    payment_status: PaymentStatus | null;
    extracted_data: unknown | null;
    raw_text: string | null;
    confidence: number | null;
    field_confidences: unknown | null;
    summary: string | null;
    ai_model: string | null;
    invoice_date: Date | null;
    due_date: Date | null;
    paid_at: Date | null;
    created_at: Date;
    updated_at: Date;
  };

  invoice_chunks: {
    id: string;
    invoice_id: string;
    document_id: string;
    page: number | null;
    chunk_index: number;
    chunk_text: string;
    chunk_hash: string;
    created_at: Date;
  };

  invoice_embeddings: {
    id: string;
    chunk_id: string;
    embedding_provider: string;
    embedding_model: string;
    embedding_dims: number;
    embedding: unknown; // pgvector driver mapping varies; typically handled via `sql` casts
    created_at: Date;
  };
}
```

#### Zod Schema for Invoice Extraction (packages/shared/src/schemas/invoice.ts)

Using Zod 4.x for runtime validation and type inference. This schema is used with the AI SDK's `generateObject` for structured extraction.

```typescript
import { z } from 'zod';

// Line item schema
export const lineItemSchema = z.object({
  description: z.string().describe('Description of the item or service'),
  quantity: z.number().nullable().describe('Quantity of items'),
  unitPrice: z.number().nullable().describe('Price per unit'),
  total: z.number().describe('Total for this line item'),
  category: z.string().optional().describe('Category (e.g., "Office Supplies", "Services")'),
});

// Supplier schema
export const supplierSchema = z.object({
  name: z.string().describe('Supplier/vendor company name'),
  address: z.string().optional().describe('Full address'),
  email: z.string().email().optional().describe('Contact email'),
  phone: z.string().optional().describe('Contact phone'),
  taxId: z.string().optional().describe('Tax ID / VAT number'),
});

// Buyer schema
export const buyerSchema = z.object({
  name: z.string().optional().describe('Buyer/customer name'),
  address: z.string().optional().describe('Buyer address'),
});

// Main invoice extraction schema
export const invoiceExtractionSchema = z.object({
  invoiceNumber: z.string().nullable().describe('Invoice number/ID'),
  date: z.string().nullable().describe('Invoice date in YYYY-MM-DD format'),
  dueDate: z.string().nullable().describe('Payment due date in YYYY-MM-DD format'),
  
  supplier: supplierSchema,
  buyer: buyerSchema.optional(),
  
  lineItems: z.array(lineItemSchema).describe('List of line items'),
  
  subtotal: z.number().nullable().describe('Subtotal before tax'),
  taxRate: z.number().optional().describe('Tax rate as decimal (e.g., 0.1 for 10%)'),
  taxAmount: z.number().nullable().describe('Total tax amount'),
  discount: z.number().optional().describe('Discount amount'),
  shippingCost: z.number().optional().describe('Shipping/delivery cost'),
  total: z.number().describe('Grand total'),
  
  currency: z.string().length(3).describe('ISO 4217 currency code (e.g., USD, EUR)'),
  paymentTerms: z.string().optional().describe('Payment terms (e.g., "Net 30")'),
  purchaseOrderNumber: z.string().optional().describe('PO number if referenced'),
  notes: z.string().optional().describe('Additional notes or comments'),
});

// Type inference from schema
export type ExtractedInvoiceData = z.infer<typeof invoiceExtractionSchema>;
export type LineItem = z.infer<typeof lineItemSchema>;

// Validation result with math reconciliation
export const validationResultSchema = z.object({
  isValid: z.boolean(),
  mathReconciled: z.boolean().describe('Whether line items + tax = total'),
  issues: z.array(z.object({
    field: z.string(),
    issue: z.string(),
    severity: z.enum(['error', 'warning', 'info']),
  })),
  suggestedCorrections: z.record(z.string(), z.unknown()).optional(),
});

export type ValidationResult = z.infer<typeof validationResultSchema>;

// Invoice validation function
export function validateExtractedInvoice(data: ExtractedInvoiceData): ValidationResult {
  const issues: ValidationResult['issues'] = [];
  
  // Math reconciliation
  const lineItemsTotal = data.lineItems.reduce((sum, item) => sum + (item.total || 0), 0);
  const calculatedTotal = lineItemsTotal + (data.taxAmount || 0) + (data.shippingCost || 0) - (data.discount || 0);
  const tolerance = 0.02; // 2 cents tolerance for rounding
  const mathReconciled = Math.abs(calculatedTotal - data.total) <= tolerance;
  
  if (!mathReconciled) {
    issues.push({
      field: 'total',
      issue: `Calculated total (${calculatedTotal.toFixed(2)}) doesn't match extracted total (${data.total.toFixed(2)})`,
      severity: 'warning',
    });
  }
  
  // Required field checks
  if (!data.invoiceNumber) {
    issues.push({ field: 'invoiceNumber', issue: 'Missing invoice number', severity: 'warning' });
  }
  if (!data.date) {
    issues.push({ field: 'date', issue: 'Missing invoice date', severity: 'warning' });
  }
  if (!data.supplier.name) {
    issues.push({ field: 'supplier.name', issue: 'Missing supplier name', severity: 'error' });
  }
  if (data.lineItems.length === 0) {
    issues.push({ field: 'lineItems', issue: 'No line items extracted', severity: 'warning' });
  }
  
  // Date validation
  if (data.date && data.dueDate) {
    const invoiceDate = new Date(data.date);
    const dueDate = new Date(data.dueDate);
    if (dueDate < invoiceDate) {
      issues.push({ field: 'dueDate', issue: 'Due date is before invoice date', severity: 'warning' });
    }
  }
  
  return {
    isValid: !issues.some(i => i.severity === 'error'),
    mathReconciled,
    issues,
  };
}
```

#### TypeScript Types (packages/shared/src/types/invoice.ts)

```typescript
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
# - Bun 1.3.x (https://bun.sh)
# - Docker & Docker Compose
# - PostgreSQL 17 (via Docker)

# Clone and setup
git clone https://github.com/your-org/involens.git
cd involens

# Install dependencies
bun install

# Start database
docker compose up -d db

# Run migrations
bun run db:migrate

# Start development servers
bun run dev
```

### Environment Variables

```env
# =============================================================================
# DATABASE
# =============================================================================
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/involens

# =============================================================================
# AI PROVIDERS (Provider-Agnostic OpenAI-Compatible Configuration)
# =============================================================================

# Chat / Q&A / Summarization (e.g., Kimi K2.5)
CHAT_BASE_URL=https://api.moonshot.cn/v1
CHAT_API_KEY=your-kimi-api-key
CHAT_MODEL=kimi-k2.5
CHAT_HEADERS_JSON={}

# Structured Extraction (can be same as chat or different model)
EXTRACTION_BASE_URL=https://api.moonshot.cn/v1
EXTRACTION_API_KEY=your-kimi-api-key
EXTRACTION_MODEL=kimi-k2.5
EXTRACTION_HEADERS_JSON={}

# Embeddings (e.g., Qwen3-Embedding-8B via compatible endpoint)
EMBEDDING_BASE_URL=https://your-embedding-provider/v1
EMBEDDING_API_KEY=your-embedding-api-key
EMBEDDING_MODEL=Qwen3-Embedding-8B
EMBEDDING_DIMS=4096
EMBEDDING_HEADERS_JSON={}

# Reranking (e.g., Qwen3-Reranker-8B)
RERANK_BASE_URL=https://your-reranker-provider/v1
RERANK_API_KEY=your-reranker-api-key
RERANK_MODEL=Qwen3-Reranker-8B
RERANK_HEADERS_JSON={}

# =============================================================================
# ALTERNATIVE: OpenAI (if using OpenAI instead of Kimi/Qwen)
# =============================================================================
# CHAT_BASE_URL=https://api.openai.com/v1
# CHAT_API_KEY=sk-...
# CHAT_MODEL=gpt-4o
# 
# EXTRACTION_BASE_URL=https://api.openai.com/v1
# EXTRACTION_API_KEY=sk-...
# EXTRACTION_MODEL=gpt-4o-mini
#
# EMBEDDING_BASE_URL=https://api.openai.com/v1
# EMBEDDING_API_KEY=sk-...
# EMBEDDING_MODEL=text-embedding-3-small
# EMBEDDING_DIMS=1536

# =============================================================================
# ALTERNATIVE: Local/Self-Hosted (Ollama, vLLM, etc.)
# =============================================================================
# CHAT_BASE_URL=http://localhost:11434/v1
# CHAT_API_KEY=ollama
# CHAT_MODEL=llama3.2
#
# EMBEDDING_BASE_URL=http://localhost:11434/v1
# EMBEDDING_API_KEY=ollama
# EMBEDDING_MODEL=nomic-embed-text
# EMBEDDING_DIMS=768

# =============================================================================
# STORAGE
# =============================================================================
STORAGE_TYPE=local
STORAGE_PATH=./uploads

# For production (S3-compatible)
# STORAGE_TYPE=s3
# AWS_ACCESS_KEY_ID=
# AWS_SECRET_ACCESS_KEY=
# AWS_S3_BUCKET=involens-uploads
# AWS_S3_REGION=us-east-1
# AWS_S3_ENDPOINT= # Optional: for S3-compatible services like MinIO, R2

# =============================================================================
# APPLICATION
# =============================================================================
APP_URL=http://localhost:5173
API_URL=http://localhost:3000
NODE_ENV=development

# =============================================================================
# OPTIONAL: Rate Limiting & Caching
# =============================================================================
# REDIS_URL=redis://localhost:6379
# RATE_LIMIT_REQUESTS_PER_MINUTE=60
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

Costs vary significantly by provider. Below are estimates for common configurations:

#### OpenAI Pricing (Reference)

| Operation | Model | Est. Cost per Invoice |
|-----------|-------|----------------------|
| Extraction | GPT-4o-mini | ~$0.01-0.03 |
| Extraction | GPT-4o (vision fallback) | ~$0.05-0.15 |
| Embedding | text-embedding-3-small | ~$0.0001 |
| Chat Query | GPT-4o | ~$0.01-0.05 |

**Monthly estimate for 1000 invoices (OpenAI)**: $15-50

#### Kimi + Qwen Pricing (Initial Release Target)

| Operation | Model | Est. Cost per Invoice |
|-----------|-------|----------------------|
| Extraction | Kimi K2.5 | ~$0.005-0.02 |
| Embedding | Qwen3-Embedding-8B | ~$0.0001 |
| Reranking | Qwen3-Reranker-8B | ~$0.0005 |
| Chat Query | Kimi K2.5 | ~$0.005-0.02 |

**Monthly estimate for 1000 invoices (Kimi/Qwen)**: $10-30

#### Self-Hosted (Ollama/vLLM)

| Operation | Model | Est. Cost per Invoice |
|-----------|-------|----------------------|
| All operations | Local models | Infrastructure cost only |

**Note**: Self-hosted requires GPU infrastructure. Suitable for privacy-sensitive deployments or high-volume usage where API costs exceed infrastructure costs.

### Additional Suggested Features (Beyond MVP)

Based on analysis of invoice management workflows, here are additional features to consider:

#### High-Value Features

1. **Smart Categorization & Tagging**
   - Auto-categorize expenses (office supplies, travel, software, etc.)
   - Custom tag system for project/department allocation
   - Machine learning to improve categorization over time

2. **Approval Workflows**
   - Multi-level approval chains based on amount thresholds
   - Email/Slack notifications for pending approvals
   - Delegation and escalation rules

3. **Accounting Integration**
   - QuickBooks, Xero, FreshBooks sync
   - Chart of accounts mapping
   - Automatic journal entry generation

4. **Receipt Matching**
   - Match invoices to purchase orders
   - Match invoices to bank transactions
   - Three-way matching (PO, receipt, invoice)

5. **Supplier Portal**
   - Self-service portal for suppliers to submit invoices
   - Status tracking for suppliers
   - Communication thread per invoice

6. **Mobile App**
   - Capture invoices via camera
   - Quick approval on mobile
   - Push notifications for urgent items

7. **Advanced Analytics Dashboard**
   - Spend by category/supplier/time period
   - Cash flow forecasting
   - Budget vs actual comparisons
   - Customizable KPI widgets

8. **Compliance & Tax Features**
   - VAT/GST validation and reporting
   - Tax jurisdiction detection
   - Compliance document generation
   - Audit-ready export packages

9. **Batch Operations**
   - Bulk approve/reject
   - Bulk categorization
   - Bulk export with templates

10. **AI-Powered Insights**
    - "You're spending 20% more on X this quarter"
    - "Supplier Y has increased prices by 15%"
    - "3 invoices from Z are missing PO numbers"
    - Anomaly detection alerts

#### Nice-to-Have Features

- **OCR Confidence Visualization**: Highlight uncertain fields in the PDF viewer
- **Version History**: Track all changes to invoice data
- **Comments & Notes**: Team collaboration on invoices
- **Scheduled Reports**: Automated email reports (weekly spend summary, etc.)
- **API Access**: REST/GraphQL API for integrations
- **Webhooks**: Real-time notifications to external systems
- **White-labeling**: Custom branding for agencies/resellers

### Resources & References

- [SvelteKit Documentation](https://kit.svelte.dev/docs)
- [Svelte 5 Runes](https://svelte.dev/docs/svelte/what-are-runes)
- [Bun Documentation](https://bun.sh/docs)
- [Hono Documentation](https://hono.dev/docs)
- [Kysely Documentation](https://kysely.dev/)
- [Vercel AI SDK](https://sdk.vercel.ai/docs)
- [AI SDK OpenAI-Compatible Provider](https://sdk.vercel.ai/providers/community-providers/openai-compatible)
- [pgvector](https://github.com/pgvector/pgvector)
- [Kimi API Documentation](https://platform.moonshot.cn/docs)
- [Qwen Models](https://huggingface.co/Qwen)
- [bits-ui (shadcn-svelte)](https://bits-ui.com/docs)
- [unpdf - Serverless PDF utilities](https://github.com/unjs/unpdf)
- [pdfplumber - PDF table extraction](https://github.com/jsvine/pdfplumber)

### Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | Feb 2026 | Initial research document |
| 1.1 | Feb 2026 | Added provider-agnostic design, reranker support, updated package versions |
| 1.3 | Feb 2026 | Three-tier PDF extraction (unpdf → microservice → vision), improved invoice boundary detection, package version updates, PyMuPDF license warning, Rust table extraction limitation note |

---

*This document serves as the foundation for InvoLens development. It should be updated as decisions are made and the project evolves.*
