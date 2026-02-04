export type EmailProvider = 'gmail' | 'outlook' | 'imap';

export type EmailAccountStatus = 'pending' | 'connected' | 'error' | 'disconnected';

export type EmailImportStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'skipped';

export interface EmailAccount {
  id: string;
  workspaceId: string;
  userId: string;
  provider: EmailProvider;
  email: string;
  status: EmailAccountStatus;
  folder: string;
  lastSyncAt: Date | null;
  lastError: string | null;
  syncFrequencyMinutes: number;
  autoProcess: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface EmailImport {
  id: string;
  emailAccountId: string;
  workspaceId: string;
  messageId: string;
  fromAddress: string | null;
  subject: string | null;
  receivedAt: Date | null;
  attachmentFilename: string | null;
  attachmentSha256: string | null;
  invoiceId: string | null;
  status: EmailImportStatus;
  errorMessage: string | null;
  processedAt: Date | null;
  createdAt: Date;
}

export interface EmailAttachment {
  filename: string;
  contentType: string;
  content: Buffer;
  sha256: string;
}

export interface EmailMessage {
  messageId: string;
  from: string;
  subject: string;
  receivedAt: Date;
  attachments: EmailAttachment[];
}

export interface EmailClientConfig {
  provider: EmailProvider;
  email: string;
  imapHost?: string;
  imapPort?: number;
  imapUseTls?: boolean;
  password?: string;
  oauthAccessToken?: string;
  oauthRefreshToken?: string;
  folder?: string;
}

export interface EmailClient {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
  fetchMessages(options: {
    since?: Date;
    limit?: number;
    folder?: string;
  }): Promise<EmailMessage[]>;
  markAsProcessed(messageId: string): Promise<void>;
}

export interface EmailSyncResult {
  messagesFound: number;
  attachmentsFound: number;
  invoicesCreated: number;
  skipped: number;
  errors: number;
}