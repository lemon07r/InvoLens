import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { db } from '../db';
import { sql } from 'kysely';

const exportRoute = new Hono();

const exportSchema = z.object({
  fields: z.array(z.string()).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  supplierIds: z.array(z.string().uuid()).optional(),
  status: z.string().optional(),
  expandLineItems: z.boolean().optional(), // If true, each line item becomes a separate row
});

// Helper to safely parse extracted_data (handles both object and string)
function parseExtractedData(data: unknown): Record<string, unknown> | null {
  if (!data) return null;
  if (typeof data === 'object') return data as Record<string, unknown>;
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  }
  return null;
}

// POST /api/export - Generate CSV export
exportRoute.post('/', zValidator('json', exportSchema), async (c) => {
  try {
    const user = c.get('user');
    const { fields, dateFrom, dateTo, supplierIds, status, expandLineItems } = c.req.valid('json');
    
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
      .where('invoices.workspace_id', '=', user.workspaceId)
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
      supplierAddress: 'Supplier Address',
      supplierTaxId: 'Supplier Tax ID',
      date: 'Invoice Date',
      dueDate: 'Due Date',
      subtotal: 'Subtotal',
      taxAmount: 'Tax',
      taxRate: 'Tax Rate',
      discount: 'Discount',
      total: 'Total',
      currency: 'Currency',
      status: 'Status',
      filename: 'Filename',
      buyerName: 'Buyer',
      buyerAddress: 'Buyer Address',
      purchaseOrderNumber: 'PO Number',
      lineItemCount: 'Line Items',
      createdAt: 'Created At',
      // Line item fields (when expandLineItems is true)
      lineItemDescription: 'Item Description',
      lineItemQuantity: 'Item Quantity',
      lineItemUnitPrice: 'Item Unit Price',
      lineItemTotal: 'Item Total',
    };
    rows.push(exportFields.map(f => headerMap[f] || f));

    // Helper function to build a row for an invoice (optionally with line item data)
    const buildRow = (
      inv: typeof invoices[0],
      data: Record<string, unknown> | null,
      supplier: Record<string, unknown> | undefined,
      buyer: Record<string, unknown> | undefined,
      lineItems: unknown[] | undefined,
      lineItem?: Record<string, unknown>
    ) => {
      const total = Number(inv.total_amount) || Number(data?.total) || 0;
      const taxAmount = Number(data?.taxAmount) || 0;
      const discount = Number(data?.discount) || 0;
      const subtotal = data?.subtotal != null ? Number(data.subtotal) : null;

      return exportFields.map(field => {
        switch (field) {
          case 'invoiceNumber':
            return String(data?.invoiceNumber ?? '');
          case 'supplierName':
            return inv.supplier_name || String(supplier?.name ?? '');
          case 'supplierAddress':
            return String(supplier?.address ?? '');
          case 'supplierTaxId':
            return String(supplier?.taxId ?? '');
          case 'date':
            return inv.invoice_date?.toISOString().split('T')[0] || String(data?.date ?? '');
          case 'dueDate':
            return inv.due_date?.toISOString().split('T')[0] || String(data?.dueDate ?? '');
          case 'subtotal':
            return subtotal != null ? String(subtotal) : '';
          case 'taxAmount':
            return taxAmount > 0 ? String(taxAmount) : '';
          case 'taxRate':
            return data?.taxRate != null ? String(data.taxRate) : '';
          case 'discount':
            return discount > 0 ? String(discount) : '';
          case 'total':
            return total > 0 ? String(total) : '';
          case 'currency':
            return inv.currency || String(data?.currency ?? '');
          case 'status':
            return inv.status;
          case 'filename':
            return inv.filename;
          case 'buyerName':
            return String(buyer?.name ?? '');
          case 'buyerAddress':
            return String(buyer?.address ?? '');
          case 'purchaseOrderNumber':
            return String(data?.purchaseOrderNumber ?? '');
          case 'lineItemCount':
            return lineItems ? String(lineItems.length) : '0';
          case 'createdAt':
            return inv.created_at?.toISOString().split('T')[0] || '';
          // Line item fields
          case 'lineItemDescription':
            return String(lineItem?.description ?? '');
          case 'lineItemQuantity':
            return lineItem?.quantity != null ? String(lineItem.quantity) : '';
          case 'lineItemUnitPrice':
            return lineItem?.unitPrice != null ? String(lineItem.unitPrice) : '';
          case 'lineItemTotal':
            return lineItem?.total != null ? String(lineItem.total) : '';
          default:
            return '';
        }
      });
    };

    // Data rows
    for (const inv of invoices) {
      const data = parseExtractedData(inv.extracted_data);
      const supplier = data?.supplier as Record<string, unknown> | undefined;
      const buyer = data?.buyer as Record<string, unknown> | undefined;
      const lineItems = data?.lineItems as Record<string, unknown>[] | undefined;

      if (expandLineItems && lineItems && lineItems.length > 0) {
        // Create one row per line item
        for (const lineItem of lineItems) {
          rows.push(buildRow(inv, data, supplier, buyer, lineItems, lineItem));
        }
      } else {
        // Single row per invoice
        rows.push(buildRow(inv, data, supplier, buyer, lineItems));
      }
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
        { id: 'supplierAddress', label: 'Supplier Address' },
        { id: 'supplierTaxId', label: 'Supplier Tax ID' },
        { id: 'date', label: 'Invoice Date' },
        { id: 'dueDate', label: 'Due Date' },
        { id: 'subtotal', label: 'Subtotal' },
        { id: 'taxAmount', label: 'Tax Amount' },
        { id: 'taxRate', label: 'Tax Rate (%)' },
        { id: 'discount', label: 'Discount' },
        { id: 'total', label: 'Total' },
        { id: 'currency', label: 'Currency' },
        { id: 'status', label: 'Status' },
        { id: 'filename', label: 'Filename' },
        { id: 'buyerName', label: 'Buyer Name' },
        { id: 'buyerAddress', label: 'Buyer Address' },
        { id: 'purchaseOrderNumber', label: 'PO Number' },
        { id: 'lineItemCount', label: 'Line Item Count' },
        { id: 'createdAt', label: 'Created Date' },
        { id: 'lineItemDescription', label: 'Item Description', lineItemField: true },
        { id: 'lineItemQuantity', label: 'Item Quantity', lineItemField: true },
        { id: 'lineItemUnitPrice', label: 'Item Unit Price', lineItemField: true },
        { id: 'lineItemTotal', label: 'Item Total', lineItemField: true },
      ],
    },
  });
});

export default exportRoute;
