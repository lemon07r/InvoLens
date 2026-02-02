# Phase 3 - Email Import Implementation Guide

This document provides implementation details for the email import feature.

## Overview

Email import allows automatic ingestion of invoice PDFs from email attachments.

## Supported Providers

1. **IMAP** - Generic email servers
2. **Gmail API** - Google Workspace
3. **Microsoft Graph** - Outlook/Office 365

## Dependencies (Already in RESEARCH.md)

```bash
bun add imapflow postal-mime @googleapis/gmail @microsoft/microsoft-graph-client
```

## Implementation Files to Create

### 1. IMAP Client (`apps/api/src/lib/email/imap-client.ts`)

```typescript
import { ImapFlow } from 'imapflow';
import PostalMime from 'postal-mime';

interface EmailConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: { user: string; pass: string };
}

export class InvoiceEmailClient {
  private config: EmailConfig;
  private client: ImapFlow | null = null;

  constructor(config: EmailConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    this.client = new ImapFlow({
      ...this.config,
      logger: false, // Disable pino for lower memory
    });
    await this.client.connect();
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.logout();
      this.client = null;
    }
  }

  async fetchInvoiceEmails(options: {
    mailbox?: string;
    since?: Date;
    subject?: string;
    maxEmails?: number;
  }) {
    // Implementation from RESEARCH.md
    // Use search() + fetchOne() pattern for Bun compatibility
  }
}
```

### 2. Gmail Client (`apps/api/src/lib/email/gmail-client.ts`)

```typescript
import { gmail_v1, auth } from '@googleapis/gmail';

export class GmailInvoiceClient {
  private gmail: gmail_v1.Gmail;

  constructor(config: { 
    clientId: string; 
    clientSecret: string; 
    refreshToken: string 
  }) {
    const oauth2Client = new auth.OAuth2(config.clientId, config.clientSecret);
    oauth2Client.setCredentials({ refresh_token: config.refreshToken });
    this.gmail = new gmail_v1.Gmail({ auth: oauth2Client });
  }

  async fetchInvoiceEmails(query = 'has:attachment filename:pdf', maxResults = 20) {
    // Implementation from RESEARCH.md
  }
}
```

### 3. Email Routes (`apps/api/src/routes/email.ts`)

```typescript
import { Hono } from 'hono';

const email = new Hono();

// POST /api/email/connect - Connect email account
email.post('/connect', async (c) => {
  // Store credentials securely
  // Test connection
});

// GET /api/email/accounts - List connected accounts
email.get('/accounts', async (c) => {
  // Return connected accounts (without passwords)
});

// POST /api/email/fetch - Fetch invoices from email
email.post('/fetch', async (c) => {
  // Trigger async job to fetch emails
  // Process attachments through invoice pipeline
});

export default email;
```

## Database Schema Addition

```sql
CREATE TABLE email_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL,
  provider TEXT NOT NULL, -- 'imap', 'gmail', 'outlook'
  email TEXT NOT NULL,
  credentials_encrypted TEXT NOT NULL, -- Encrypted JSON
  last_sync TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE email_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID REFERENCES email_accounts(id),
  message_id TEXT NOT NULL,
  subject TEXT,
  from_address TEXT,
  invoice_id UUID REFERENCES invoices(id),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Environment Variables

```env
# IMAP
IMAP_HOST=imap.example.com
IMAP_PORT=993
IMAP_SECURE=true
IMAP_USER=your-email@example.com
IMAP_PASS=your-app-password

# Gmail
GMAIL_CLIENT_ID=your-client-id.apps.googleusercontent.com
GMAIL_CLIENT_SECRET=your-client-secret
GMAIL_REFRESH_TOKEN=your-refresh-token

# Outlook
OUTLOOK_CLIENT_ID=your-azure-app-id
OUTLOOK_CLIENT_SECRET=your-azure-secret
OUTLOOK_TENANT_ID=your-tenant-id
```

## Key Considerations

1. **Memory efficiency** - Process one email at a time
2. **Deduplication** - Check SHA256 before processing
3. **Rate limiting** - Respect provider limits
4. **Security** - Encrypt stored credentials
5. **Background jobs** - Use graphile-worker for async processing
