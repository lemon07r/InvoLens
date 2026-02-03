import { db } from '../db';
import { extractPDF } from '../lib/pdf/extractor';
import { storeFile, validatePDF, getFile } from '../lib/storage';
import { getAIServices } from '../lib/ai';
import { extractInvoiceWithAI } from '../lib/ai/extraction';
import { SUMMARY_SYSTEM_PROMPT, createSummaryPrompt, DISPLAY_NAME_SYSTEM_PROMPT, createDisplayNamePrompt } from '../lib/ai/prompts';
import { validateExtractedInvoice, type ExtractedInvoiceData } from '@involens/shared';
import { sql } from 'kysely';
import { DEFAULT_WORKSPACE_ID } from '../lib/constants';

interface ProcessResult {
  invoiceId: string;
  documentId: string;
  status: 'success' | 'partial' | 'failed';
  extractedData?: ExtractedInvoiceData;
  validation?: ReturnType<typeof validateExtractedInvoice>;
  error?: string;
}

export async function processInvoiceUpload(
  buffer: Buffer,
  filename: string,
  workspaceId: string = DEFAULT_WORKSPACE_ID
): Promise<ProcessResult> {
  // Validate PDF
  const validation = validatePDF(buffer);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // Store file
  const stored = await storeFile(buffer, filename, workspaceId);

  // Check for duplicate
  const existing = await db
    .selectFrom('documents')
    .where('workspace_id', '=', workspaceId)
    .where('sha256', '=', stored.sha256)
    .selectAll()
    .executeTakeFirst();

  if (existing) {
    // Return existing invoice
    const existingInvoice = await db
      .selectFrom('invoices')
      .where('document_id', '=', existing.id)
      .selectAll()
      .executeTakeFirst();

    if (existingInvoice) {
      return {
        invoiceId: existingInvoice.id,
        documentId: existing.id,
        status: 'success',
        extractedData: existingInvoice.extracted_data as ExtractedInvoiceData | undefined,
      };
    }
  }

  // Extract text from PDF
  const extraction = await extractPDF(buffer);

  // Create document record
  const [document] = await db
    .insertInto('documents')
    .values({
      workspace_id: workspaceId,
      filename,
      sha256: stored.sha256,
      size_bytes: stored.sizeBytes,
      page_count: extraction.pageCount,
      storage_path: stored.path,
    })
    .returningAll()
    .execute();

  // Create invoice record
  const [invoice] = await db
    .insertInto('invoices')
    .values({
      workspace_id: workspaceId,
      document_id: document.id,
      status: 'extracting',
    })
    .returningAll()
    .execute();

  try {
    // Initialize AI services early (singleton, so this is fast if already initialized)
    const aiServices = getAIServices();
    
    // AI extraction - this is the main bottleneck
    const extractedData = await extractInvoiceWithAI(extraction.text, aiServices);
    const validationResult = validateExtractedInvoice(extractedData);

    // Run all post-extraction tasks in parallel for maximum speed:
    // 1. Summary generation
    // 2. Display name generation  
    // 3. Supplier lookup/creation
    // 4. Chunk creation for RAG
    const [summaryResult, displayNameResult, supplierResult, _chunksResult] = await Promise.allSettled([
      aiServices.chat.generateText(createSummaryPrompt(extractedData), SUMMARY_SYSTEM_PROMPT),
      aiServices.chat.generateText(createDisplayNamePrompt(extractedData), DISPLAY_NAME_SYSTEM_PROMPT),
      extractedData.supplier?.name 
        ? findOrCreateSupplier(workspaceId, extractedData.supplier.name, extractedData.supplier)
        : Promise.resolve(null),
      createInvoiceChunks(invoice.id, extraction.pagesText, extractedData),
    ]);

    // Process summary result
    let summary: string | null = null;
    if (summaryResult.status === 'fulfilled') {
      summary = summaryResult.value.text;
    } else {
      console.error('Summary generation failed:', summaryResult.reason);
    }

    // Process display name result
    let displayName: string | null = null;
    if (displayNameResult.status === 'fulfilled') {
      displayName = displayNameResult.value.text.trim().slice(0, 100); // Limit to 100 chars
    } else {
      console.error('Display name generation failed:', displayNameResult.reason);
      // Fallback to a simple generated name
      const supplier = extractedData.supplier?.name || 'Unknown';
      const invoiceNum = extractedData.invoiceNumber || 'Invoice';
      displayName = `${supplier} - ${invoiceNum}`.slice(0, 100);
    }

    // Process supplier result
    let supplierId: string | null = null;
    if (supplierResult.status === 'fulfilled') {
      supplierId = supplierResult.value;
    } else {
      console.error('Supplier creation failed:', supplierResult.reason);
    }

    // Update invoice with extracted data
    await db
      .updateTable('invoices')
      .set({
        status: validationResult.isValid ? 'validated' : 'extracted',
        display_name: displayName,
        extracted_data: JSON.stringify(extractedData),
        confidence: extraction.quality.confidence,
        summary,
        supplier_id: supplierId,
        invoice_date: extractedData.date ? new Date(extractedData.date) : null,
        due_date: extractedData.dueDate ? new Date(extractedData.dueDate) : null,
        total_amount: extractedData.total?.toString() ?? null,
        currency: extractedData.currency || null,
        updated_at: new Date(),
      })
      .where('id', '=', invoice.id)
      .execute();

    return {
      invoiceId: invoice.id,
      documentId: document.id,
      status: validationResult.isValid ? 'success' : 'partial',
      extractedData,
      validation: validationResult,
    };
  } catch (error) {
    // Update invoice status to failed
    await db
      .updateTable('invoices')
      .set({
        status: 'failed',
        updated_at: new Date(),
      })
      .where('id', '=', invoice.id)
      .execute();

    return {
      invoiceId: invoice.id,
      documentId: document.id,
      status: 'failed',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

async function findOrCreateSupplier(
  workspaceId: string,
  name: string,
  supplierData: { address?: string; email?: string; phone?: string; taxId?: string }
): Promise<string> {
  const normalizedName = name.toLowerCase().trim().replace(/\s+/g, ' ');

  // Try to find existing supplier
  const existing = await db
    .selectFrom('suppliers')
    .where('workspace_id', '=', workspaceId)
    .where('normalized_name', '=', normalizedName)
    .select('id')
    .executeTakeFirst();

  if (existing) {
    return existing.id;
  }

  // Create new supplier
  const [supplier] = await db
    .insertInto('suppliers')
    .values({
      workspace_id: workspaceId,
      name,
      normalized_name: normalizedName,
      metadata: JSON.stringify(supplierData),
    })
    .returning('id')
    .execute();

  return supplier.id;
}

async function createInvoiceChunks(
  invoiceId: string,
  pagesText: string[],
  extractedData: ExtractedInvoiceData
): Promise<void> {
  const chunks: Array<{
    invoice_id: string;
    page: number | null;
    chunk_index: number;
    chunk_type: string;
    chunk_text: string;
    token_count: number | null;
  }> = [];

  let chunkIndex = 0;

  // Page text chunks
  for (let i = 0; i < pagesText.length; i++) {
    const pageText = pagesText[i];
    if (pageText.trim().length > 0) {
      chunks.push({
        invoice_id: invoiceId,
        page: i + 1,
        chunk_index: chunkIndex++,
        chunk_type: 'page_text',
        chunk_text: pageText,
        token_count: estimateTokens(pageText),
      });
    }
  }

  // Header chunk (supplier + buyer info)
  const headerParts: string[] = [];
  if (extractedData.supplier) {
    headerParts.push(`Supplier: ${extractedData.supplier.name}`);
    if (extractedData.supplier.address) headerParts.push(`Address: ${extractedData.supplier.address}`);
  }
  if (extractedData.buyer?.name) {
    headerParts.push(`Buyer: ${extractedData.buyer.name}`);
  }
  if (extractedData.invoiceNumber) {
    headerParts.push(`Invoice #: ${extractedData.invoiceNumber}`);
  }
  if (extractedData.date) {
    headerParts.push(`Date: ${extractedData.date}`);
  }

  if (headerParts.length > 0) {
    const headerText = headerParts.join('\n');
    chunks.push({
      invoice_id: invoiceId,
      page: null,
      chunk_index: chunkIndex++,
      chunk_type: 'header',
      chunk_text: headerText,
      token_count: estimateTokens(headerText),
    });
  }

  // Totals chunk
  const totalsParts: string[] = [];
  if (extractedData.subtotal !== null) totalsParts.push(`Subtotal: ${extractedData.subtotal}`);
  if (extractedData.taxAmount !== null) totalsParts.push(`Tax: ${extractedData.taxAmount}`);
  if (extractedData.discount) totalsParts.push(`Discount: ${extractedData.discount}`);
  totalsParts.push(`Total: ${extractedData.total} ${extractedData.currency}`);

  const totalsText = totalsParts.join('\n');
  chunks.push({
    invoice_id: invoiceId,
    page: null,
    chunk_index: chunkIndex++,
    chunk_type: 'totals',
    chunk_text: totalsText,
    token_count: estimateTokens(totalsText),
  });

  // Line items chunks (group 10-20 items per chunk)
  const lineItems = extractedData.lineItems || [];
  const itemsPerChunk = 15;
  for (let i = 0; i < lineItems.length; i += itemsPerChunk) {
    const itemGroup = lineItems.slice(i, i + itemsPerChunk);
    const itemsText = itemGroup
      .map((item, idx) => `${i + idx + 1}. ${item.description} - Qty: ${item.quantity ?? 'N/A'}, Unit: ${item.unitPrice ?? 'N/A'}, Total: ${item.total}`)
      .join('\n');

    chunks.push({
      invoice_id: invoiceId,
      page: null,
      chunk_index: chunkIndex++,
      chunk_type: 'line_items_group',
      chunk_text: itemsText,
      token_count: estimateTokens(itemsText),
    });
  }

  // Insert all chunks
  if (chunks.length > 0) {
    await db.insertInto('invoice_chunks').values(chunks).execute();
  }
}

function estimateTokens(text: string): number {
  // Rough estimate: ~4 characters per token
  return Math.ceil(text.length / 4);
}

// Get invoice by ID
export async function getInvoice(invoiceId: string, workspaceId: string = DEFAULT_WORKSPACE_ID) {
  return db
    .selectFrom('invoices')
    .innerJoin('documents', 'documents.id', 'invoices.document_id')
    .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
    .where('invoices.id', '=', invoiceId)
    .where('invoices.workspace_id', '=', workspaceId)
    .select([
      'invoices.id',
      'invoices.document_id',
      'invoices.status',
      'invoices.display_name',
      'invoices.extracted_data',
      'invoices.confidence',
      'invoices.summary',
      'invoices.invoice_date',
      'invoices.due_date',
      'invoices.total_amount',
      'invoices.currency',
      'invoices.created_at',
      'invoices.updated_at',
      'documents.filename',
      'documents.page_count',
      'suppliers.name as supplier_name',
    ])
    .executeTakeFirst();
}

// List invoices with pagination
export async function listInvoices(
  workspaceId: string = DEFAULT_WORKSPACE_ID,
  options: { page?: number; pageSize?: number; status?: string; supplierId?: string } = {}
) {
  const { page = 1, pageSize = 20, status, supplierId } = options;
  const offset = (page - 1) * pageSize;

  let query = db
    .selectFrom('invoices')
    .innerJoin('documents', 'documents.id', 'invoices.document_id')
    .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
    .where('invoices.workspace_id', '=', workspaceId);

  if (status) {
    query = query.where('invoices.status', '=', status);
  }
  if (supplierId) {
    query = query.where('invoices.supplier_id', '=', supplierId);
  }

  const [items, countResult, statusCountsResult] = await Promise.all([
    query
      .select([
        'invoices.id',
        'invoices.status',
        'invoices.display_name',
        'invoices.confidence',
        'invoices.invoice_date',
        'invoices.total_amount',
        'invoices.currency',
        'invoices.created_at',
        'documents.filename',
        'suppliers.name as supplier_name',
        sql<string>`invoices.extracted_data->>'invoiceNumber'`.as('invoice_number'),
      ])
      .orderBy('invoices.created_at', 'desc')
      .limit(pageSize)
      .offset(offset)
      .execute(),
    query
      .select(sql<number>`count(*)::int`.as('count'))
      .executeTakeFirst(),
    // Get status counts for all invoices in workspace (not filtered by status/supplier)
    db
      .selectFrom('invoices')
      .where('workspace_id', '=', workspaceId)
      .select([
        sql<number>`count(*) filter (where status = 'validated')::int`.as('validated'),
        sql<number>`count(*) filter (where status in ('uploaded', 'extracting', 'extracted'))::int`.as('pending'),
        sql<number>`count(*) filter (where status = 'failed')::int`.as('failed'),
        sql<number>`count(*)::int`.as('total'),
      ])
      .executeTakeFirst(),
  ]);

  const total = countResult?.count ?? 0;
  const totalPages = Math.ceil(total / pageSize);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages,
    hasMore: offset + items.length < total,
    statusCounts: {
      validated: statusCountsResult?.validated ?? 0,
      pending: statusCountsResult?.pending ?? 0,
      failed: statusCountsResult?.failed ?? 0,
      total: statusCountsResult?.total ?? 0,
    },
  };
}

// Reprocess invoice
export async function reprocessInvoice(invoiceId: string, workspaceId: string = DEFAULT_WORKSPACE_ID) {
  const invoice = await db
    .selectFrom('invoices')
    .innerJoin('documents', 'documents.id', 'invoices.document_id')
    .where('invoices.id', '=', invoiceId)
    .where('invoices.workspace_id', '=', workspaceId)
    .select(['invoices.id', 'documents.storage_path'])
    .executeTakeFirst();

  if (!invoice) {
    throw new Error('Invoice not found');
  }

  // Run file retrieval and cleanup in parallel
  const [buffer] = await Promise.all([
    getFile(invoice.storage_path),
    // Delete existing embeddings and chunks in sequence (FK constraint)
    (async () => {
      await db
        .deleteFrom('invoice_embeddings')
        .where('chunk_id', 'in', 
          db.selectFrom('invoice_chunks')
            .where('invoice_id', '=', invoiceId)
            .select('id')
        )
        .execute();
      await db.deleteFrom('invoice_chunks').where('invoice_id', '=', invoiceId).execute();
    })(),
  ]);

  // Re-extract PDF and run AI extraction
  const extraction = await extractPDF(buffer);
  const aiServices = getAIServices();
  const extractedData = await extractInvoiceWithAI(extraction.text, aiServices);
  const validationResult = validateExtractedInvoice(extractedData);

  // Run invoice update and chunk creation in parallel
  await Promise.all([
    db
      .updateTable('invoices')
      .set({
        status: validationResult.isValid ? 'validated' : 'extracted',
        extracted_data: JSON.stringify(extractedData),
        confidence: extraction.quality.confidence,
        updated_at: new Date(),
      })
      .where('id', '=', invoiceId)
      .execute(),
    createInvoiceChunks(invoiceId, extraction.pagesText, extractedData),
  ]);

  return { extractedData, validation: validationResult };
}
