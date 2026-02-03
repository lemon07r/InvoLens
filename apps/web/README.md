# InvoLens Web Frontend

SvelteKit frontend for the InvoLens invoice management application.

## Tech Stack

- **Framework**: SvelteKit with Svelte 5
- **Styling**: Tailwind CSS v4 (with `@tailwindcss/vite` plugin)
- **Icons**: lucide-svelte
- **Runtime**: Bun

## Development

```bash
# Install dependencies (from project root)
bun install

# Start development server
bun run dev

# Type check
bun run check

# Build for production
bun run build
```

The development server runs at `http://localhost:5173`

## Project Structure

```
src/
├── lib/
│   ├── api/
│   │   └── client.ts       # API client with typed responses
│   ├── components/
│   │   └── ui/             # Reusable UI components (Button, Badge, etc.)
│   └── utils.ts            # Utility functions (formatCurrency, formatDate)
├── routes/
│   ├── +layout.svelte      # App layout with sidebar navigation
│   ├── +page.svelte        # Dashboard
│   ├── upload/             # Invoice upload (drag-and-drop)
│   ├── invoices/           # Invoice list and detail views
│   │   └── [id]/           # Single invoice detail
│   ├── chat/               # RAG chat interface
│   └── export/             # CSV export with field selection
└── app.css                 # Tailwind CSS v4 config with custom theme
```

## Environment Variables

Create `.env` file:

```env
PUBLIC_API_URL=http://localhost:3000
```

## Key Features

- **Dashboard**: System health status, invoice stats, recent invoices
- **Upload**: Drag-and-drop PDF upload with progress and results
- **Invoices**: List with pagination, filtering, archive/delete actions
- **Invoice Detail**: Full extracted data, line items, archive/delete
- **Chat**: Natural language queries with source citations
- **Export**: Configurable CSV export with date filters

## Svelte 5 Notes

This project uses Svelte 5 runes:
- `$state` for reactive state
- `$effect` for side effects
- `$props` for component props
- `{@const}` for template-level type narrowing
- Snippets (`{#snippet}`) for component children

## Tailwind CSS v4 Notes

Tailwind v4 uses a different configuration approach:
- Config is in `src/app.css` using `@theme` directive
- Plugins use `@plugin` directive
- Requires `@tailwindcss/vite` plugin in `vite.config.ts`

```ts
// vite.config.ts
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [tailwindcss(), sveltekit()]
});
```
