# InvoLens - TODO

This document tracks remaining implementation tasks and improvements.

## Phase 3 - Email Import (Not Started)

Email import allows automatic ingestion of invoice PDFs from email attachments.

### Dependencies to Install

```bash
cd apps/api && bun add imapflow postal-mime @googleapis/gmail @microsoft/microsoft-graph-client
```

### Database Migration Required

Create `apps/api/src/db/migrations/003_email_accounts.ts`:

```sql
-- Email accounts table
CREATE TABLE email_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  provider TEXT NOT NULL, -- 'imap', 'gmail', 'outlook'
  email TEXT NOT NULL,
  credentials_encrypted TEXT NOT NULL, -- Encrypted JSON
  last_sync TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Email imports tracking table
CREATE TABLE email_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID REFERENCES email_accounts(id) ON DELETE CASCADE,
  message_id TEXT NOT NULL,
  subject TEXT,
  from_address TEXT,
  invoice_id UUID REFERENCES invoices(id),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX email_imports_message_id_uidx ON email_imports (account_id, message_id);
```

### Files to Create

1. **IMAP Client** - `apps/api/src/lib/email/imap-client.ts`
   - Use `imapflow` with `logger: false` for lower memory
   - Implement `search()` + `fetchOne()` pattern for Bun compatibility
   - Process one email at a time for memory efficiency

2. **Gmail Client** - `apps/api/src/lib/email/gmail-client.ts`
   - OAuth2 authentication with refresh tokens
   - Query: `has:attachment filename:pdf`

3. **Outlook Client** - `apps/api/src/lib/email/outlook-client.ts` (can defer to post-MVP)
   - Microsoft Graph API integration

4. **Email Parser** - `apps/api/src/lib/email/parser.ts`
   - Use `postal-mime` for parsing (zero deps, MIT-0 license)
   - Extract PDF attachments

5. **Email Service** - `apps/api/src/services/email.service.ts`
   - Fetch emails with PDF attachments
   - Deduplicate by SHA256 before processing
   - Process through existing `processInvoiceUpload` pipeline

6. **Email Routes** - `apps/api/src/routes/email.ts`
   - `POST /api/email/connect` - Connect email account
   - `GET /api/email/accounts` - List connected accounts
   - `DELETE /api/email/accounts/:id` - Disconnect account
   - `POST /api/email/fetch` - Trigger fetch job

7. **Frontend Pages**
   - `apps/web/src/routes/email/+page.svelte` - Email account management UI

### Environment Variables

```env
# IMAP (Generic)
IMAP_HOST=imap.example.com
IMAP_PORT=993
IMAP_SECURE=true

# Gmail OAuth
GMAIL_CLIENT_ID=your-client-id.apps.googleusercontent.com
GMAIL_CLIENT_SECRET=your-client-secret

# Outlook/Microsoft Graph (optional)
OUTLOOK_CLIENT_ID=your-azure-app-id
OUTLOOK_CLIENT_SECRET=your-azure-secret
OUTLOOK_TENANT_ID=your-tenant-id

# Encryption key for stored credentials
EMAIL_CREDENTIALS_KEY=your-32-byte-encryption-key
```

### Key Considerations

- **Security**: Encrypt stored credentials at rest
- **Rate limiting**: Respect provider limits (Gmail: 250 quota units/user/second)
- **Background jobs**: Consider `graphile-worker` for async processing
- **Deduplication**: Check SHA256 hash before processing attachments

---

## Future Improvements

### Testing

- [ ] Add integration tests for API endpoints
- [ ] Add tests for invoice processing pipeline
- [ ] Add tests for RAG retrieval and chat
- [x] Add E2E tests for frontend flows (Playwright - `bun run test:e2e`)

### Performance

- [ ] Add request logging middleware for debugging
- [ ] Consider adding rate limiting (mentioned in RESEARCH.md)
- [ ] Profile and optimize large PDF processing
- [ ] Add caching for frequently accessed invoices

### Features

- [ ] Authentication (better-auth) - Phase 0 incomplete
- [ ] Multi-workspace support (currently uses DEFAULT_WORKSPACE_ID)
- [ ] Invoice PDF preview in frontend
- [ ] Bulk operations (delete, export selected)
- [ ] Advanced search filters (amount range, date range)
- [ ] Supplier management UI

### Code Quality

- [ ] Add more comprehensive error handling
- [ ] Add OpenAPI/Swagger documentation
- [ ] Add request validation middleware
- [ ] Consider adding structured logging (pino)

---

## Recently Completed

### Feature Improvements (2026-02-02)

- [x] **Chat history persistence** - Chat page loads history from API on mount using `getChatHistory()`
- [x] **Parallel upload processing** - Replaced sequential loop with `Promise.allSettled` and configurable concurrency (`UPLOAD_CONCURRENCY_LIMIT`)
- [x] **Single invoice chat** - Added `invoiceId` filter to RAG retrieval and chat endpoint; new `InvoiceChat.svelte` component on invoice detail page
- [x] **Editable invoice fields** - Invoice detail page now supports edit mode for all fields (invoice number, supplier/buyer info, line items, dates, amounts, payment info, notes)
- [x] **AI-assisted editing** - New `POST /api/invoices/:id/ai-edit` endpoint; users describe changes in natural language and AI suggests corrections
- [x] **Extraction speed optimization** - Parallelized post-extraction tasks (summary, display name, supplier lookup, chunk creation) using `Promise.allSettled`

### Session Fixes (2026-02-02)

- [x] Fixed FK violation in `reprocessInvoice` - now deletes embeddings before chunks
- [x] Replaced hardcoded workspace IDs in `chat.ts` and `export.ts` with `DEFAULT_WORKSPACE_ID` constant
- [x] Optimized AI client creation to reuse chat client when extraction config is identical
- [x] Created migration `002_add_cascade_delete.ts` to add ON DELETE CASCADE to `invoice_embeddings.chunk_id`
- [x] Fixed Tailwind CSS v4 - added `@tailwindcss/vite` plugin to vite.config.ts
- [x] Added Playwright E2E tests for all frontend pages (7 tests)
- [x] Fixed health endpoint response format to match frontend expectations
- [x] Fixed multi-file upload - native event listener for better Svelte 5 compatibility
- [x] Added extraction timeout (60s default) to prevent stuck invoices
- [x] Added JSON mode support for AI extraction (`EXTRACTION_JSON_MODE` env var)
- [x] Implemented permanent delete feature with archive rename
- [x] Updated invoice list and detail pages with archive/delete buttons

---

## Reference Documents

- `RESEARCH.md` - Full technical specification
- `docs/PHASE3-EMAIL-IMPORT.md` - Detailed email import implementation guide
- `docs/PHASE4-FRONTEND.md` - Frontend implementation guide
- `AGENTS.md` - Agent documentation and project overview
