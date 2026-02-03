import { Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  // Add display_name column to invoices table
  // This is a user-editable name that defaults to an AI-generated name
  // The original filename is preserved in the documents table
  await db.schema
    .alterTable('invoices')
    .addColumn('display_name', 'text')
    .execute();
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .alterTable('invoices')
    .dropColumn('display_name')
    .execute();
}
