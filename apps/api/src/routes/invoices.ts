import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { getInvoice, listInvoices, reprocessInvoice } from '../services/invoice.service';
import { generateChunkEmbeddings } from '../services/rag.service';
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
    const { page, pageSize, status, supplierId } = c.req.valid('query');
    const result = await listInvoices(undefined, { page, pageSize, status, supplierId });
    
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
    const id = c.req.param('id');
    const invoice = await getInvoice(id);
    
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
  extractedData: z.record(z.string(), z.unknown()).optional(),
  status: z.enum(['uploaded', 'extracting', 'extracted', 'validated', 'failed', 'archived']).optional(),
});

// PATCH /api/invoices/:id - Update invoice
invoices.patch('/:id', zValidator('json', updateSchema), async (c) => {
  try {
    const id = c.req.param('id');
    const updates = c.req.valid('json');
    
    const existing = await getInvoice(id);
    if (!existing) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' },
      }, 404);
    }
    
    const updateData: Record<string, unknown> = { updated_at: new Date() };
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
    
    const updated = await getInvoice(id);
    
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

// DELETE /api/invoices/:id - Soft delete (archive) invoice
invoices.delete('/:id', async (c) => {
  try {
    const id = c.req.param('id');
    
    const existing = await getInvoice(id);
    if (!existing) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Invoice not found' },
      }, 404);
    }
    
    await db
      .updateTable('invoices')
      .set({ status: 'archived', updated_at: new Date() })
      .where('id', '=', id)
      .execute();
    
    return c.json({
      success: true,
      data: { id, status: 'archived' },
    });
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
    const id = c.req.param('id');
    
    const result = await reprocessInvoice(id);
    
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

export default invoices;
