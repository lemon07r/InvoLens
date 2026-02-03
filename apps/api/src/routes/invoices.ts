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

export default invoices;
