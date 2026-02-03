# Phase 4 - Frontend Implementation Guide

> **⚠️ HISTORICAL DOCUMENT**: This was the original planning guide. The frontend is now **fully implemented** using Svelte 5 + Tailwind CSS v4. See `apps/web/README.md` for current documentation and `apps/web/src/` for the actual implementation.
>
> **Key differences from this guide:**
> - Uses Svelte 5 runes (`$state`, `$effect`, `$props`) instead of Svelte 4 stores
> - Uses Tailwind CSS v4 with `@tailwindcss/vite` plugin (not `tailwind.config.js`)
> - No `bits-ui` - uses custom UI components with snippets
> - Structure simplified (no separate `stores/` folder)

---

This document provides the original implementation plan for the SvelteKit frontend.

## Overview

The frontend provides UI for:
- Invoice upload (drag-and-drop)
- Invoice list and detail views
- Chat interface with citations
- CSV export
- Dashboard/analytics

## Setup

```bash
cd apps/web
bun create svelte@latest . --template skeleton --typescript --prettier --eslint
bun add -D tailwindcss postcss autoprefixer
bun add bits-ui lucide-svelte
```

## Project Structure

```
apps/web/
├── src/
│   ├── lib/
│   │   ├── components/
│   │   │   ├── ui/              # Base UI components
│   │   │   ├── invoice/         # Invoice-specific components
│   │   │   ├── chat/            # Chat components
│   │   │   └── upload/          # Upload components
│   │   ├── stores/
│   │   │   ├── invoices.ts      # Invoice state
│   │   │   └── chat.ts          # Chat state
│   │   └── api/
│   │       └── client.ts        # API client
│   ├── routes/
│   │   ├── +layout.svelte       # App layout
│   │   ├── +page.svelte         # Dashboard
│   │   ├── invoices/
│   │   │   ├── +page.svelte     # Invoice list
│   │   │   └── [id]/
│   │   │       └── +page.svelte # Invoice detail
│   │   ├── upload/
│   │   │   └── +page.svelte     # Upload page
│   │   ├── chat/
│   │   │   └── +page.svelte     # Chat interface
│   │   └── export/
│   │       └── +page.svelte     # Export page
│   └── app.html
├── static/
├── tailwind.config.js
└── package.json
```

## Key Components

### 1. API Client (`src/lib/api/client.ts`)

```typescript
const API_BASE = import.meta.env.PUBLIC_API_URL || 'http://localhost:3000';

export async function uploadInvoices(files: File[]) {
  const formData = new FormData();
  files.forEach(f => formData.append('files', f));
  
  const res = await fetch(`${API_BASE}/api/upload`, {
    method: 'POST',
    body: formData,
  });
  return res.json();
}

export async function getInvoices(params?: { page?: number; status?: string }) {
  const query = new URLSearchParams(params as Record<string, string>);
  const res = await fetch(`${API_BASE}/api/invoices?${query}`);
  return res.json();
}

export async function getInvoice(id: string) {
  const res = await fetch(`${API_BASE}/api/invoices/${id}`);
  return res.json();
}

export async function sendChatMessage(message: string, history: Array<{role: string; content: string}>) {
  const res = await fetch(`${API_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history }),
  });
  return res.json();
}
```

### 2. Upload Component (`src/lib/components/upload/Dropzone.svelte`)

```svelte
<script lang="ts">
  import { uploadInvoices } from '$lib/api/client';
  
  let files: File[] = [];
  let uploading = false;
  let results: any[] = [];
  
  function handleDrop(e: DragEvent) {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer?.files || []);
    files = [...files, ...dropped.filter(f => f.type === 'application/pdf')];
  }
  
  async function upload() {
    uploading = true;
    try {
      const res = await uploadInvoices(files);
      results = res.data.results;
    } finally {
      uploading = false;
    }
  }
</script>

<div 
  class="border-2 border-dashed rounded-lg p-8 text-center"
  on:drop={handleDrop}
  on:dragover|preventDefault
>
  <p>Drop PDF invoices here</p>
  <!-- File list and upload button -->
</div>
```

### 3. Invoice List (`src/routes/invoices/+page.svelte`)

```svelte
<script lang="ts">
  import { onMount } from 'svelte';
  import { getInvoices } from '$lib/api/client';
  
  let invoices: any[] = [];
  let loading = true;
  
  onMount(async () => {
    const res = await getInvoices();
    invoices = res.data.items;
    loading = false;
  });
</script>

<div class="container mx-auto p-4">
  <h1 class="text-2xl font-bold mb-4">Invoices</h1>
  
  {#if loading}
    <p>Loading...</p>
  {:else}
    <table class="w-full">
      <thead>
        <tr>
          <th>Filename</th>
          <th>Supplier</th>
          <th>Total</th>
          <th>Date</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {#each invoices as invoice}
          <tr>
            <td><a href="/invoices/{invoice.id}">{invoice.filename}</a></td>
            <td>{invoice.supplier_name || '-'}</td>
            <td>{invoice.total_amount} {invoice.currency}</td>
            <td>{invoice.invoice_date || '-'}</td>
            <td>{invoice.status}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>
```

### 4. Chat Interface (`src/routes/chat/+page.svelte`)

```svelte
<script lang="ts">
  import { sendChatMessage } from '$lib/api/client';
  
  let messages: Array<{role: string; content: string; sources?: any[]}> = [];
  let input = '';
  let loading = false;
  
  async function send() {
    if (!input.trim()) return;
    
    const userMessage = { role: 'user', content: input };
    messages = [...messages, userMessage];
    input = '';
    loading = true;
    
    try {
      const res = await sendChatMessage(userMessage.content, messages.slice(0, -1));
      messages = [...messages, { 
        role: 'assistant', 
        content: res.data.response,
        sources: res.data.sources 
      }];
    } finally {
      loading = false;
    }
  }
</script>

<div class="flex flex-col h-screen">
  <div class="flex-1 overflow-y-auto p-4">
    {#each messages as msg}
      <div class="mb-4 {msg.role === 'user' ? 'text-right' : ''}">
        <div class="inline-block p-3 rounded-lg {msg.role === 'user' ? 'bg-blue-500 text-white' : 'bg-gray-100'}">
          {msg.content}
        </div>
        {#if msg.sources?.length}
          <div class="text-xs text-gray-500 mt-1">
            Sources: {msg.sources.map(s => s.invoiceNumber || s.invoiceId).join(', ')}
          </div>
        {/if}
      </div>
    {/each}
  </div>
  
  <div class="p-4 border-t">
    <form on:submit|preventDefault={send} class="flex gap-2">
      <input 
        bind:value={input} 
        placeholder="Ask about your invoices..."
        class="flex-1 border rounded px-3 py-2"
        disabled={loading}
      />
      <button type="submit" disabled={loading} class="bg-blue-500 text-white px-4 py-2 rounded">
        Send
      </button>
    </form>
  </div>
</div>
```

## Environment Variables

```env
# apps/web/.env
PUBLIC_API_URL=http://localhost:3000
```

## Styling

Use Tailwind CSS with these recommended plugins:
- `@tailwindcss/forms` - Form styling
- `@tailwindcss/typography` - Prose styling for chat

## Key Features to Implement

1. **Upload Page**
   - Drag-and-drop zone
   - File list with progress
   - Extraction results display
   - Validation warnings

2. **Invoice List**
   - Pagination
   - Filtering by status/supplier
   - Search
   - Bulk actions

3. **Invoice Detail**
   - Extracted data display
   - Edit mode for corrections
   - Line items table
   - PDF preview (optional)
   - Reprocess button

4. **Chat**
   - Message history
   - Source citations with links
   - Clear history button

5. **Export**
   - Field selection
   - Date range filter
   - Download CSV

6. **Dashboard**
   - Total invoices count
   - Spending by supplier
   - Recent invoices
   - Processing status
