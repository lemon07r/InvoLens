import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE INDEX IF NOT EXISTS idx_invoices_search_text 
    ON invoices USING gin(to_tsvector('english', COALESCE(display_name, '') || ' ' || COALESCE(summary, '')))
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_invoices_date_range 
    ON invoices (workspace_id, invoice_date)
    WHERE invoice_date IS NOT NULL
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_invoices_amount_range 
    ON invoices (workspace_id, (total_amount::numeric))
    WHERE total_amount IS NOT NULL
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_invoices_status_workspace 
    ON invoices (workspace_id, status)
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_invoices_supplier_workspace 
    ON invoices (workspace_id, supplier_id)
    WHERE supplier_id IS NOT NULL
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_invoices_created_desc 
    ON invoices (workspace_id, created_at DESC)
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_suppliers_name_search 
    ON suppliers USING gin(to_tsvector('english', name))
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_suppliers_name_search`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_invoices_created_desc`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_invoices_supplier_workspace`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_invoices_status_workspace`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_invoices_amount_range`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_invoices_date_range`.execute(db);
  await sql`DROP INDEX IF EXISTS idx_invoices_search_text`.execute(db);
}