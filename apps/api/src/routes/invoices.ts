import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { getInvoice, listInvoices, reprocessInvoice } from '../services/invoice.service';
import { generateChunkEmbeddings } from '../services/rag.service';
import { getAIServices } from '../lib/ai';
import { db } from '../db';

const invoices = new Hono();

// Query params schema for list
const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  status: z.string().optional(),
  supplierId: z.string().uuid().optional(),
});

// GET /api/invoices - List invoices
invoices.get('/', zValidator('query', listQuerySchema), async (c) => {
  try {
    const user = c.get('user');
    const { page, pageSize, status, supplierId } = c.req.valid('query');
    const result = await listInvoices(user.workspaceId, { page, pageSize, status, supplierId });
    
    return c.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('List invoices error:', error);
    return c.json({
      success: false,
      error: { code: 'LIST_ERROR', message: 'Failed to list invoices' },
    }, 500);
  }
});

// GET /api/invoices/:id - Get single invoice
invoices.get('/:id', async (c) => {
  try {
    const user = c.get('user');
    const id = c.req.param('id');
    const invoice = await getInvoice(id, user.workspaceId);
    
    if (!invoice) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' },
      }, 404);
    }
    
    return c.json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    console.error('Get invoice error:', error);
    return c.json({
      success: false,
      error: { code: 'GET_ERROR', message: 'Failed to get invoice' },
    }, 500);
  }
});

// Update schema
const updateSchema = z.object({
  displayName: z.string().max(100).optional(),
  extractedData: z.record(z.string(), z.unknown()).optional(),
  status: z.enum(['uploaded', 'extracting', 'extracted', 'validated', 'failed', 'archived']).optional(),
});

// PATCH /api/invoices/:id - Update invoice
invoices.patch('/:id', zValidator('json', updateSchema), async (c) => {
  try {
    const user = c.get('user');
    const id = c.req.param('id');
    const updates = c.req.valid('json');
    
    const existing = await getInvoice(id, user.workspaceId);
    if (!existing) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' },
      }, 404);
    }
    
    const updateData: Record<string, unknown> = { updated_at: new Date() };
    if (updates.displayName !== undefined) {
      updateData.display_name = updates.displayName;
    }
    if (updates.extractedData) {
      updateData.extracted_data = JSON.stringify(updates.extractedData);
    }
    if (updates.status) {
      updateData.status = updates.status;
    }
    
    await db
      .updateTable('invoices')
      .set(updateData)
      .where('id', '=', id)
      .execute();
    
    const updated = await getInvoice(id, user.workspaceId);
    
    return c.json({
      success: true,
      data: updated,
    });
  } catch (error) {
    console.error('Update invoice error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_ERROR', message: 'Failed to update invoice' },
    }, 500);
  }
});

// DELETE /api/invoices/:id - Archive (soft delete) or permanently delete invoice
// Query param: ?permanent=true for hard delete
invoices.delete('/:id', async (c) => {
  try {
    const user = c.get('user');
    const id = c.req.param('id');
    const permanent = c.req.query('permanent') === 'true';
    
    const existing = await getInvoice(id, user.workspaceId);
    if (!existing) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' },
      }, 404);
    }
    
    if (permanent) {
      // Hard delete: remove all related data
      // Order matters due to foreign key constraints
      
      // 1. Delete embeddings (references chunks)
      await db
        .deleteFrom('invoice_embeddings')
        .where('chunk_id', 'in', 
          db.selectFrom('invoice_chunks')
            .where('invoice_id', '=', id)
            .select('id')
        )
        .execute();
      
      // 2. Delete chunks (references invoice)
      await db
        .deleteFrom('invoice_chunks')
        .where('invoice_id', '=', id)
        .execute();
      
      // 3. Get document_id before deleting invoice
      const documentId = existing.document_id;
      
      // 4. Delete invoice (references document and supplier)
      await db
        .deleteFrom('invoices')
        .where('id', '=', id)
        .execute();
      
      // 5. Delete document if no other invoices reference it
      // (in case of duplicate detection, multiple invoices could share a document)
      const otherInvoices = await db
        .selectFrom('invoices')
        .where('document_id', '=', documentId)
        .select('id')
        .executeTakeFirst();
      
      if (!otherInvoices) {
        // Get storage path before deleting document
        const doc = await db
          .selectFrom('documents')
          .where('id', '=', documentId)
          .select('storage_path')
          .executeTakeFirst();
        
        await db
          .deleteFrom('documents')
          .where('id', '=', documentId)
          .execute();
        
        // Optionally delete the file from storage
        // Note: We don't delete the file here to avoid data loss
        // The file can be cleaned up separately if needed
        console.log(`Document ${documentId} deleted. File at: ${doc?.storage_path}`);
      }
      
      return c.json({
        success: true,
        data: { id, deleted: true, permanent: true },
      });
    } else {
      // Soft delete: just archive
      await db
        .updateTable('invoices')
        .set({ status: 'archived', updated_at: new Date() })
        .where('id', '=', id)
        .execute();
      
      return c.json({
        success: true,
        data: { id, status: 'archived', archived: true },
      });
    }
  } catch (error) {
    console.error('Delete invoice error:', error);
    return c.json({
      success: false,
      error: { code: 'DELETE_ERROR', message: 'Failed to delete invoice' },
    }, 500);
  }
});

// POST /api/invoices/:id/reprocess - Re-run AI extraction
invoices.post('/:id/reprocess', async (c) => {
  try {
    const user = c.get('user');
    const id = c.req.param('id');
    
    const result = await reprocessInvoice(id, user.workspaceId);
    
    // Regenerate embeddings
    generateChunkEmbeddings(id).catch(err => {
      console.error(`Failed to regenerate embeddings for ${id}:`, err);
    });
    
    return c.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Reprocess invoice error:', error);
    const message = error instanceof Error ? error.message : 'Failed to reprocess invoice';
    const status = message === 'Invoice not found' ? 404 : 500;
    
    return c.json({
      success: false,
      error: { code: 'REPROCESS_ERROR', message },
    }, status);
  }
});

// AI edit request schema
const aiEditSchema = z.object({
  instruction: z.string().min(1).max(1000),
  currentData: z.record(z.string(), z.unknown()),
});

// POST /api/invoices/:id/ai-edit - Get AI-suggested edits for invoice fields
invoices.post('/:id/ai-edit', zValidator('json', aiEditSchema), async (c) => {
  try {
    const user = c.get('user');
    const id = c.req.param('id');
    const { instruction, currentData } = c.req.valid('json');
    
    const existing = await getInvoice(id, user.workspaceId);
    if (!existing) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' },
      }, 404);
    }
    
    const aiServices = getAIServices();
    
    const systemPrompt = `You are an AI assistant that helps correct and improve invoice data.
You will receive the current invoice data and an instruction from the user.
Your task is to return the corrected/improved invoice data as valid JSON.

IMPORTANT RULES:
1. Only modify fields that are relevant to the user's instruction
2. Keep all other fields unchanged
3. Return the complete invoice data object, not just the changed fields
4. Ensure all numeric values are numbers (not strings)
5. Ensure dates are in YYYY-MM-DD format
6. Return ONLY valid JSON, no explanations or markdown`;

    const userPrompt = `Current invoice data:
${JSON.stringify(currentData, null, 2)}

User instruction: ${instruction}

Return the corrected invoice data as JSON:`;

    const result = await aiServices.chat.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);
    
    // Parse the AI response as JSON
    let suggestedData;
    try {
      // Try to extract JSON from the response (handle markdown code blocks)
      let jsonStr = result.text.trim();
      const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) {
        jsonStr = jsonMatch[1].trim();
      }
      suggestedData = JSON.parse(jsonStr);
    } catch (parseError) {
      console.error('Failed to parse AI response as JSON:', result.text);
      return c.json({
        success: false,
        error: { code: 'AI_PARSE_ERROR', message: 'AI returned invalid JSON. Please try a different instruction.' },
      }, 400);
    }
    
    return c.json({
      success: true,
      data: {
        suggestedData,
        instruction,
      },
    });
  } catch (error) {
    console.error('AI edit error:', error);
    return c.json({
      success: false,
      error: { code: 'AI_EDIT_ERROR', message: 'Failed to get AI suggestions' },
    }, 500);
  }
});

// Bulk operations schema
const bulkDeleteSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  permanent: z.boolean().default(false),
});

// POST /api/invoices/bulk/delete - Bulk delete/archive invoices
invoices.post('/bulk/delete', zValidator('json', bulkDeleteSchema), async (c) => {
  try {
    const user = c.get('user');
    const { ids, permanent } = c.req.valid('json');

    const results: { id: string; success: boolean; error?: string }[] = [];

    for (const id of ids) {
      try {
        const existing = await getInvoice(id, user.workspaceId);
        if (!existing) {
          results.push({ id, success: false, error: 'Not found' });
          continue;
        }

        if (permanent) {
          // Hard delete
          await db
            .deleteFrom('invoice_embeddings')
            .where('chunk_id', 'in',
              db.selectFrom('invoice_chunks')
                .where('invoice_id', '=', id)
                .select('id')
            )
            .execute();

          await db.deleteFrom('invoice_chunks').where('invoice_id', '=', id).execute();
          await db.deleteFrom('invoices').where('id', '=', id).execute();
        } else {
          // Soft delete (archive)
          await db
            .updateTable('invoices')
            .set({ status: 'archived', updated_at: new Date() })
            .where('id', '=', id)
            .execute();
        }

        results.push({ id, success: true });
      } catch (err) {
        results.push({ id, success: false, error: 'Delete failed' });
      }
    }

    const successCount = results.filter(r => r.success).length;

    return c.json({
      success: true,
      data: {
        processed: results.length,
        succeeded: successCount,
        failed: results.length - successCount,
        results,
      },
    });
  } catch (error) {
    console.error('Bulk delete error:', error);
    return c.json({
      success: false,
      error: { code: 'BULK_DELETE_ERROR', message: 'Failed to perform bulk delete' },
    }, 500);
  }
});

// Bulk status update schema
const bulkStatusSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  status: z.enum(['validated', 'archived']),
});

// POST /api/invoices/bulk/status - Bulk update invoice status
invoices.post('/bulk/status', zValidator('json', bulkStatusSchema), async (c) => {
  try {
    const user = c.get('user');
    const { ids, status } = c.req.valid('json');

    const result = await db
      .updateTable('invoices')
      .set({ status, updated_at: new Date() })
      .where('id', 'in', ids)
      .where('workspace_id', '=', user.workspaceId)
      .executeTakeFirst();

    return c.json({
      success: true,
      data: {
        updated: Number(result.numUpdatedRows),
      },
    });
  } catch (error) {
    console.error('Bulk status update error:', error);
    return c.json({
      success: false,
      error: { code: 'BULK_STATUS_ERROR', message: 'Failed to update invoice statuses' },
    }, 500);
  }
});

// Advanced search schema
const searchQuerySchema = z.object({
  query: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  amountMin: z.coerce.number().optional(),
  amountMax: z.coerce.number().optional(),
  suppliers: z.string().optional(), // comma-separated supplier IDs
  statuses: z.string().optional(), // comma-separated statuses
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  sortBy: z.enum(['created_at', 'invoice_date', 'total_amount', 'display_name']).default('created_at'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

// GET /api/invoices/search - Advanced search
invoices.get('/search', zValidator('query', searchQuerySchema), async (c) => {
  try {
    const user = c.get('user');
    const {
      query,
      dateFrom,
      dateTo,
      amountMin,
      amountMax,
      suppliers,
      statuses,
      page,
      pageSize,
      sortBy,
      sortOrder,
    } = c.req.valid('query');

    const offset = (page - 1) * pageSize;

    let dbQuery = db
      .selectFrom('invoices')
      .innerJoin('documents', 'documents.id', 'invoices.document_id')
      .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
      .where('invoices.workspace_id', '=', user.workspaceId);

    // Text search
    if (query && query.trim()) {
      const searchTerm = `%${query.trim().toLowerCase()}%`;
      dbQuery = dbQuery.where((eb) =>
        eb.or([
          eb('invoices.display_name', 'ilike', searchTerm),
          eb('invoices.summary', 'ilike', searchTerm),
          eb('suppliers.name', 'ilike', searchTerm),
        ])
      );
    }

    // Date range
    if (dateFrom) {
      dbQuery = dbQuery.where('invoices.invoice_date', '>=', new Date(dateFrom));
    }
    if (dateTo) {
      dbQuery = dbQuery.where('invoices.invoice_date', '<=', new Date(dateTo));
    }

    // Amount range - cast to any to avoid strict type issues with string/number comparison
    if (amountMin !== undefined) {
      dbQuery = dbQuery.where('invoices.total_amount', '>=', amountMin.toString() as any);
    }
    if (amountMax !== undefined) {
      dbQuery = dbQuery.where('invoices.total_amount', '<=', amountMax.toString() as any);
    }

    // Supplier filter
    if (suppliers) {
      const supplierIds = suppliers.split(',').filter(Boolean);
      if (supplierIds.length > 0) {
        dbQuery = dbQuery.where('invoices.supplier_id', 'in', supplierIds);
      }
    }

    // Status filter
    if (statuses) {
      const statusList = statuses.split(',').filter(Boolean);
      if (statusList.length > 0) {
        dbQuery = dbQuery.where('invoices.status', 'in', statusList);
      }
    }

    // Get total count
    const countQuery = dbQuery
      .select(db.fn.count<number>('invoices.id').as('count'));

    // Get results
    const resultsQuery = dbQuery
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
      ])
      .orderBy(`invoices.${sortBy}`, sortOrder)
      .limit(pageSize)
      .offset(offset);

    const [countResult, items] = await Promise.all([
      countQuery.executeTakeFirst(),
      resultsQuery.execute(),
    ]);

    const total = Number(countResult?.count || 0);
    const totalPages = Math.ceil(total / pageSize);

    return c.json({
      success: true,
      data: {
        items,
        total,
        page,
        pageSize,
        totalPages,
        hasMore: offset + items.length < total,
      },
    });
  } catch (error) {
    console.error('Search error:', error);
    return c.json({
      success: false,
      error: { code: 'SEARCH_ERROR', message: 'Failed to search invoices' },
    }, 500);
  }
});

// GET /api/invoices/:id/pdf - Get PDF for preview
invoices.get('/:id/pdf', async (c) => {
  try {
    const user = c.get('user');
    const id = c.req.param('id');

    const invoice = await db
      .selectFrom('invoices')
      .innerJoin('documents', 'documents.id', 'invoices.document_id')
      .where('invoices.id', '=', id)
      .where('invoices.workspace_id', '=', user.workspaceId)
      .select(['documents.storage_path', 'documents.filename'])
      .executeTakeFirst();

    if (!invoice) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' },
      }, 404);
    }

    // Return the storage path - frontend can use this to request the file
    return c.json({
      success: true,
      data: {
        storagePath: invoice.storage_path,
        filename: invoice.filename,
      },
    });
  } catch (error) {
    console.error('Get PDF error:', error);
    return c.json({
      success: false,
      error: { code: 'PDF_ERROR', message: 'Failed to get PDF info' },
    }, 500);
  }
});

export default invoices;
