import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('workspaces')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('name', 'varchar(255)', (col) => col.notNull())
    .addColumn('slug', 'varchar(100)', (col) => col.notNull().unique())
    .addColumn('owner_id', 'uuid', (col) => col.notNull())
    .addColumn('settings', 'jsonb', (col) => col.defaultTo(sql`'{}'::jsonb`))
    .addColumn('max_invoices', 'integer', (col) => col.defaultTo(1000))
    .addColumn('max_storage_mb', 'integer', (col) => col.defaultTo(5000))
    .addColumn('features', 'jsonb', (col) => col.defaultTo(sql`'{"chat": true, "export": true}'::jsonb`))
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createTable('workspace_members')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade')
    )
    .addColumn('user_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade')
    )
    .addColumn('role', 'varchar(50)', (col) => col.notNull().defaultTo('member'))
    .addColumn('invited_by', 'uuid', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('invited_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addColumn('accepted_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('workspace_members_unique', ['workspace_id', 'user_id'])
    .execute();

  await db.schema
    .createTable('workspace_invitations')
    .addColumn('id', 'uuid', (col) => col.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade')
    )
    .addColumn('email', 'varchar(255)', (col) => col.notNull())
    .addColumn('role', 'varchar(50)', (col) => col.notNull().defaultTo('member'))
    .addColumn('token', 'varchar(64)', (col) => col.notNull().unique())
    .addColumn('invited_by', 'uuid', (col) => col.notNull().references('users.id').onDelete('cascade'))
    .addColumn('expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('accepted_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createIndex('idx_workspace_members_workspace')
    .on('workspace_members')
    .column('workspace_id')
    .execute();

  await db.schema
    .createIndex('idx_workspace_members_user')
    .on('workspace_members')
    .column('user_id')
    .execute();

  await db.schema
    .createIndex('idx_workspace_invitations_email')
    .on('workspace_invitations')
    .column('email')
    .execute();

  await db.schema
    .createIndex('idx_workspaces_owner')
    .on('workspaces')
    .column('owner_id')
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropIndex('idx_workspaces_owner').execute();
  await db.schema.dropIndex('idx_workspace_invitations_email').execute();
  await db.schema.dropIndex('idx_workspace_members_user').execute();
  await db.schema.dropIndex('idx_workspace_members_workspace').execute();
  await db.schema.dropTable('workspace_invitations').execute();
  await db.schema.dropTable('workspace_members').execute();
  await db.schema.dropTable('workspaces').execute();
}