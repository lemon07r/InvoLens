import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('email_accounts')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('user_id', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('provider', 'varchar(50)', (col) => col.notNull())
    .addColumn('email', 'varchar(255)', (col) => col.notNull())
    .addColumn('credentials_encrypted', 'text')
    .addColumn('oauth_access_token_encrypted', 'text')
    .addColumn('oauth_refresh_token_encrypted', 'text')
    .addColumn('oauth_expires_at', 'timestamptz')
    .addColumn('imap_host', 'varchar(255)')
    .addColumn('imap_port', 'integer')
    .addColumn('imap_use_tls', 'boolean', (col) => col.defaultTo(true))
    .addColumn('folder', 'varchar(255)', (col) => col.defaultTo('INBOX'))
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('pending'))
    .addColumn('last_sync_at', 'timestamptz')
    .addColumn('last_error', 'text')
    .addColumn('sync_frequency_minutes', 'integer', (col) => col.defaultTo(60))
    .addColumn('auto_process', 'boolean', (col) => col.defaultTo(true))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('email_imports')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('email_account_id', 'uuid', (col) =>
      col.notNull().references('email_accounts.id').onDelete('cascade')
    )
    .addColumn('workspace_id', 'uuid', (col) => col.notNull())
    .addColumn('message_id', 'varchar(500)', (col) => col.notNull())
    .addColumn('from_address', 'varchar(255)')
    .addColumn('subject', 'varchar(1000)')
    .addColumn('received_at', 'timestamptz')
    .addColumn('attachment_filename', 'varchar(255)')
    .addColumn('attachment_sha256', 'varchar(64)')
    .addColumn('invoice_id', 'uuid')
    .addColumn('status', 'varchar(50)', (col) => col.notNull().defaultTo('pending'))
    .addColumn('error_message', 'text')
    .addColumn('processed_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('email_imports_unique_message', ['email_account_id', 'message_id', 'attachment_sha256'])
    .execute();

  await db.schema
    .createIndex('idx_email_accounts_workspace')
    .on('email_accounts')
    .column('workspace_id')
    .execute();

  await db.schema
    .createIndex('idx_email_accounts_user')
    .on('email_accounts')
    .column('user_id')
    .execute();

  await db.schema
    .createIndex('idx_email_accounts_status')
    .on('email_accounts')
    .column('status')
    .execute();

  await db.schema
    .createIndex('idx_email_imports_account')
    .on('email_imports')
    .column('email_account_id')
    .execute();

  await db.schema
    .createIndex('idx_email_imports_workspace')
    .on('email_imports')
    .column('workspace_id')
    .execute();

  await db.schema
    .createIndex('idx_email_imports_status')
    .on('email_imports')
    .column('status')
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropIndex('idx_email_imports_status').execute();
  await db.schema.dropIndex('idx_email_imports_workspace').execute();
  await db.schema.dropIndex('idx_email_imports_account').execute();
  await db.schema.dropIndex('idx_email_accounts_status').execute();
  await db.schema.dropIndex('idx_email_accounts_user').execute();
  await db.schema.dropIndex('idx_email_accounts_workspace').execute();
  await db.schema.dropTable('email_imports').execute();
  await db.schema.dropTable('email_accounts').execute();
}