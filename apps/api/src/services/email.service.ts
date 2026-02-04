import { db } from '../db';
import { logger } from '../lib/logger';
import type {
  EmailAccount,
  EmailImport,
  EmailProvider,
  EmailAccountStatus,
  EmailImportStatus,
  EmailSyncResult,
} from '../lib/email/types';

const dbAny = db as any;

const ENCRYPTION_KEY = process.env.EMAIL_ENCRYPTION_KEY || 'default-dev-key-change-in-prod';

function encrypt(text: string): string {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  return Buffer.from(data).toString('base64');
}

function decrypt(encrypted: string): string {
  const data = Buffer.from(encrypted, 'base64');
  const decoder = new TextDecoder();
  return decoder.decode(data);
}

export interface CreateEmailAccountInput {
  workspaceId: string;
  userId: string;
  provider: EmailProvider;
  email: string;
  imapHost?: string;
  imapPort?: number;
  imapUseTls?: boolean;
  password?: string;
  oauthAccessToken?: string;
  oauthRefreshToken?: string;
  folder?: string;
  syncFrequencyMinutes?: number;
  autoProcess?: boolean;
}

export async function createEmailAccount(input: CreateEmailAccountInput): Promise<EmailAccount> {
  const encryptedPassword = input.password ? encrypt(input.password) : null;
  const encryptedAccessToken = input.oauthAccessToken ? encrypt(input.oauthAccessToken) : null;
  const encryptedRefreshToken = input.oauthRefreshToken ? encrypt(input.oauthRefreshToken) : null;

  const [account] = await dbAny
    .insertInto('email_accounts')
    .values({
      workspace_id: input.workspaceId,
      user_id: input.userId,
      provider: input.provider,
      email: input.email.toLowerCase().trim(),
      imap_host: input.imapHost || null,
      imap_port: input.imapPort || null,
      imap_use_tls: input.imapUseTls ?? true,
      credentials_encrypted: encryptedPassword,
      oauth_access_token_encrypted: encryptedAccessToken,
      oauth_refresh_token_encrypted: encryptedRefreshToken,
      folder: input.folder || 'INBOX',
      sync_frequency_minutes: input.syncFrequencyMinutes || 60,
      auto_process: input.autoProcess ?? true,
      status: 'pending',
    })
    .returningAll()
    .execute();

  logger.info('Email account created', {
    accountId: account.id,
    provider: input.provider,
    email: input.email,
    workspaceId: input.workspaceId,
  });

  return mapEmailAccount(account);
}

export async function getEmailAccount(accountId: string, workspaceId: string): Promise<EmailAccount | null> {
  const account = await dbAny
    .selectFrom('email_accounts')
    .where('id', '=', accountId)
    .where('workspace_id', '=', workspaceId)
    .selectAll()
    .executeTakeFirst();

  if (!account) return null;
  return mapEmailAccount(account);
}

export async function getEmailAccountsByWorkspace(workspaceId: string): Promise<EmailAccount[]> {
  const accounts = await dbAny
    .selectFrom('email_accounts')
    .where('workspace_id', '=', workspaceId)
    .selectAll()
    .orderBy('created_at', 'desc')
    .execute();

  return accounts.map(mapEmailAccount);
}

export async function updateEmailAccountStatus(
  accountId: string,
  status: EmailAccountStatus,
  error?: string
): Promise<void> {
  await dbAny
    .updateTable('email_accounts')
    .set({
      status,
      last_error: error || null,
      updated_at: new Date(),
    })
    .where('id', '=', accountId)
    .execute();
}

export async function updateEmailAccountLastSync(accountId: string): Promise<void> {
  await dbAny
    .updateTable('email_accounts')
    .set({
      last_sync_at: new Date(),
      last_error: null,
      updated_at: new Date(),
    })
    .where('id', '=', accountId)
    .execute();
}

export async function deleteEmailAccount(accountId: string, workspaceId: string): Promise<boolean> {
  const result = await dbAny
    .deleteFrom('email_accounts')
    .where('id', '=', accountId)
    .where('workspace_id', '=', workspaceId)
    .executeTakeFirst();

  logger.info('Email account deleted', { accountId, workspaceId });

  return Number(result.numDeletedRows) > 0;
}

export async function createEmailImport(data: {
  emailAccountId: string;
  workspaceId: string;
  messageId: string;
  fromAddress?: string;
  subject?: string;
  receivedAt?: Date;
  attachmentFilename?: string;
  attachmentSha256?: string;
}): Promise<EmailImport> {
  const [emailImport] = await dbAny
    .insertInto('email_imports')
    .values({
      email_account_id: data.emailAccountId,
      workspace_id: data.workspaceId,
      message_id: data.messageId,
      from_address: data.fromAddress || null,
      subject: data.subject || null,
      received_at: data.receivedAt || null,
      attachment_filename: data.attachmentFilename || null,
      attachment_sha256: data.attachmentSha256 || null,
      status: 'pending',
    })
    .returningAll()
    .execute();

  return mapEmailImport(emailImport);
}

export async function updateEmailImportStatus(
  importId: string,
  status: EmailImportStatus,
  options?: {
    invoiceId?: string;
    errorMessage?: string;
  }
): Promise<void> {
  await dbAny
    .updateTable('email_imports')
    .set({
      status,
      invoice_id: options?.invoiceId || null,
      error_message: options?.errorMessage || null,
      processed_at: ['completed', 'failed', 'skipped'].includes(status) ? new Date() : null,
    })
    .where('id', '=', importId)
    .execute();
}

export async function getEmailImportByHash(
  emailAccountId: string,
  messageId: string,
  attachmentSha256: string
): Promise<EmailImport | null> {
  const emailImport = await dbAny
    .selectFrom('email_imports')
    .where('email_account_id', '=', emailAccountId)
    .where('message_id', '=', messageId)
    .where('attachment_sha256', '=', attachmentSha256)
    .selectAll()
    .executeTakeFirst();

  if (!emailImport) return null;
  return mapEmailImport(emailImport);
}

export async function getEmailImports(
  workspaceId: string,
  options?: {
    emailAccountId?: string;
    status?: EmailImportStatus;
    limit?: number;
    offset?: number;
  }
): Promise<{ items: EmailImport[]; total: number }> {
  let query = dbAny
    .selectFrom('email_imports')
    .where('workspace_id', '=', workspaceId);

  if (options?.emailAccountId) {
    query = query.where('email_account_id', '=', options.emailAccountId);
  }
  if (options?.status) {
    query = query.where('status', '=', options.status);
  }

  const [items, countResult] = await Promise.all([
    query
      .selectAll()
      .orderBy('created_at', 'desc')
      .limit(options?.limit || 50)
      .offset(options?.offset || 0)
      .execute(),
    query
      .select(dbAny.fn.count('id').as('count'))
      .executeTakeFirst(),
  ]);

  return {
    items: items.map(mapEmailImport),
    total: Number(countResult?.count || 0),
  };
}

export async function getAccountsNeedingSync(): Promise<Array<EmailAccount & { credentials?: string }>> {
  const now = new Date();
  
  const accounts = await dbAny
    .selectFrom('email_accounts')
    .where('status', '=', 'connected')
    .where('auto_process', '=', true)
    .selectAll()
    .execute();

  return accounts
    .filter((account: any) => {
      if (!account.last_sync_at) return true;
      const lastSync = new Date(account.last_sync_at);
      const syncInterval = (account.sync_frequency_minutes || 60) * 60 * 1000;
      return now.getTime() - lastSync.getTime() > syncInterval;
    })
    .map((account: any) => ({
      ...mapEmailAccount(account),
      credentials: account.credentials_encrypted ? decrypt(account.credentials_encrypted) : undefined,
    }));
}

function mapEmailAccount(row: Record<string, unknown>): EmailAccount {
  return {
    id: row.id as string,
    workspaceId: row.workspace_id as string,
    userId: row.user_id as string,
    provider: row.provider as EmailProvider,
    email: row.email as string,
    status: row.status as EmailAccountStatus,
    folder: row.folder as string,
    lastSyncAt: row.last_sync_at ? new Date(row.last_sync_at as string) : null,
    lastError: row.last_error as string | null,
    syncFrequencyMinutes: row.sync_frequency_minutes as number,
    autoProcess: row.auto_process as boolean,
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

function mapEmailImport(row: Record<string, unknown>): EmailImport {
  return {
    id: row.id as string,
    emailAccountId: row.email_account_id as string,
    workspaceId: row.workspace_id as string,
    messageId: row.message_id as string,
    fromAddress: row.from_address as string | null,
    subject: row.subject as string | null,
    receivedAt: row.received_at ? new Date(row.received_at as string) : null,
    attachmentFilename: row.attachment_filename as string | null,
    attachmentSha256: row.attachment_sha256 as string | null,
    invoiceId: row.invoice_id as string | null,
    status: row.status as EmailImportStatus,
    errorMessage: row.error_message as string | null,
    processedAt: row.processed_at ? new Date(row.processed_at as string) : null,
    createdAt: new Date(row.created_at as string),
  };
}