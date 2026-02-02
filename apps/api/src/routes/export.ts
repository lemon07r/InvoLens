import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { db } from '../db';
import { sql } from 'kysely';
import { DEFAULT_WORKSPACE_ID } from '../lib/constants';

const exportRoute = new Hono();

const exportSchema = z.object({
  fields: z.array(z.string()).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  supplierIds: z.array(z.string().uuid()).optional(),
  status: z.string().optional(),
});

// POST /api/export - Generate CSV export
exportRoute.post('/', zValidator('json', exportSchema), async (c) => {
  try {
    const { fields, dateFrom, dateTo, supplierIds, status } = c.req.valid('json');
    
    // Default fields if not specified
    const exportFields = fields || [
      'invoiceNumber',
      'supplierName',
      'date',
      'dueDate',
      'subtotal',
      'taxAmount',
      'total',
      'currency',
      'status',
    ];

    // Build query
    let query = db
      .selectFrom('invoices')
      .innerJoin('documents', 'documents.id', 'invoices.document_id')
      .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
      .where('invoices.workspace_id', '=', DEFAULT_WORKSPACE_ID)
      .where('invoices.status', '!=', 'archived');

    if (dateFrom) {
      query = query.where('invoices.invoice_date', '>=', new Date(dateFrom));
    }
    if (dateTo) {
      query = query.where('invoices.invoice_date', '<=', new Date(dateTo));
    }
    if (supplierIds && supplierIds.length > 0) {
      query = query.where('invoices.supplier_id', 'in', supplierIds);
    }
    if (status) {
      query = query.where('invoices.status', '=', status);
    }

    const invoices = await query
      .select([
        'invoices.id',
        'invoices.status',
        'invoices.extracted_data',
        'invoices.invoice_date',
        'invoices.due_date',
        'invoices.total_amount',
        'invoices.currency',
        'invoices.created_at',
        'documents.filename',
        'suppliers.name as supplier_name',
      ])
      .orderBy('invoices.invoice_date', 'desc')
      .execute();

    // Build CSV
    const rows: string[][] = [];
    
    // Header row
    const headerMap: Record<string, string> = {
      invoiceNumber: 'Invoice Number',
      supplierName: 'Supplier',
      date: 'Invoice Date',
      dueDate: 'Due Date',
      subtotal: 'Subtotal',
      taxAmount: 'Tax',
      total: 'Total',
      currency: 'Currency',
      status: 'Status',
      filename: 'Filename',
      buyerName: 'Buyer',
    };
    rows.push(exportFields.map(f => headerMap[f] || f));

    // Data rows
    for (const inv of invoices) {
      const data = inv.extracted_data as Record<string, unknown> | null;
      const row = exportFields.map(field => {
        switch (field) {
          case 'invoiceNumber':
            return data?.invoiceNumber as string || '';
          case 'supplierName':
            return inv.supplier_name || (data?.supplier as Record<string, unknown>)?.name as string || '';
          case 'date':
            return inv.invoice_date?.toISOString().split('T')[0] || data?.date as string || '';
          case 'dueDate':
            return inv.due_date?.toISOString().split('T')[0] || data?.dueDate as string || '';
          case 'subtotal':
            return String(data?.subtotal ?? '');
          case 'taxAmount':
            return String(data?.taxAmount ?? '');
          case 'total':
            return String(inv.total_amount ?? data?.total ?? '');
          case 'currency':
            return inv.currency || data?.currency as string || '';
          case 'status':
            return inv.status;
          case 'filename':
            return inv.filename;
          case 'buyerName':
            return (data?.buyer as Record<string, unknown>)?.name as string || '';
          default:
            return '';
        }
      });
      rows.push(row);
    }

    // Convert to CSV string
    const csv = rows
      .map(row => row.map(cell => {
        // Escape quotes and wrap in quotes if contains comma or quote
        const escaped = String(cell).replace(/"/g, '""');
        return escaped.includes(',') || escaped.includes('"') || escaped.includes('\n')
          ? `"${escaped}"`
          : escaped;
      }).join(','))
      .join('\n');

    // Return CSV file
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="invoices-export-${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });
  } catch (error) {
    console.error('Export error:', error);
    return c.json({
      success: false,
      error: { code: 'EXPORT_ERROR', message: 'Failed to generate export' },
    }, 500);
  }
});

// GET /api/export/fields - Get available export fields
exportRoute.get('/fields', (c) => {
  return c.json({
    success: true,
    data: {
      fields: [
        { id: 'invoiceNumber', label: 'Invoice Number' },
        { id: 'supplierName', label: 'Supplier Name' },
        { id: 'date', label: 'Invoice Date' },
        { id: 'dueDate', label: 'Due Date' },
        { id: 'subtotal', label: 'Subtotal' },
        { id: 'taxAmount', label: 'Tax Amount' },
        { id: 'total', label: 'Total' },
        { id: 'currency', label: 'Currency' },
        { id: 'status', label: 'Status' },
        { id: 'filename', label: 'Filename' },
        { id: 'buyerName', label: 'Buyer Name' },
      ],
    },
  });
});

export default exportRoute;
