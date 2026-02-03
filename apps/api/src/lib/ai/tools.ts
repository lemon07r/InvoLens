import { z } from 'zod';
import { db } from '../../db';
import { sql } from 'kysely';

/**
 * AI Tools for Invoice Management
 * 
 * These tools give the AI the ability to:
 * 1. Perform accurate calculations
 * 2. Query invoice data directly
 * 3. Aggregate and analyze spending
 * 4. Look up specific invoice details
 */

// Calculator tool schema
const calculatorSchema = z.object({
  expression: z.string().describe('A mathematical expression to evaluate, e.g., "100 + 50 * 2" or "1234.56 - 789.12"'),
});

// Find extreme invoice schema
const findExtremeInvoiceSchema = z.object({
  type: z.enum(['highest', 'lowest']).describe('Whether to find the highest or lowest amount'),
  limit: z.number().min(1).max(10).default(1).describe('Number of results to return'),
  supplierId: z.string().uuid().optional().describe('Optional: filter by supplier ID'),
  dateFrom: z.string().optional().describe('Optional: start date filter (YYYY-MM-DD)'),
  dateTo: z.string().optional().describe('Optional: end date filter (YYYY-MM-DD)'),
});

// Aggregate spending schema
const aggregateSpendingSchema = z.object({
  groupBy: z.enum(['supplier', 'month', 'year']).describe('How to group the spending data'),
  dateFrom: z.string().optional().describe('Optional: start date filter (YYYY-MM-DD)'),
  dateTo: z.string().optional().describe('Optional: end date filter (YYYY-MM-DD)'),
  limit: z.number().min(1).max(20).default(10).describe('Number of results to return'),
});

// Get invoice details schema
const getInvoiceDetailsSchema = z.object({
  invoiceId: z.string().uuid().optional().describe('The invoice ID (UUID)'),
  invoiceNumber: z.string().optional().describe('The invoice number to search for'),
});

// Search invoices schema
const searchInvoicesSchema = z.object({
  supplierName: z.string().optional().describe('Supplier name to search for (partial match)'),
  dateFrom: z.string().optional().describe('Start date (YYYY-MM-DD)'),
  dateTo: z.string().optional().describe('End date (YYYY-MM-DD)'),
  minAmount: z.number().optional().describe('Minimum total amount'),
  maxAmount: z.number().optional().describe('Maximum total amount'),
  limit: z.number().min(1).max(20).default(10).describe('Number of results to return'),
});

// Analyze line items schema
const analyzeLineItemsSchema = z.object({
  searchTerm: z.string().optional().describe('Search term to find in line item descriptions'),
  invoiceId: z.string().uuid().optional().describe('Limit to a specific invoice'),
  limit: z.number().min(1).max(50).default(20).describe('Number of results to return'),
});

// Calculator execute function
async function executeCalculator(params: z.infer<typeof calculatorSchema>) {
  const { expression } = params;
  try {
    // Sanitize: only allow numbers, operators, parentheses, and decimal points
    const sanitized = expression.replace(/[^0-9+\-*/().%\s]/g, '');
    if (sanitized !== expression.trim()) {
      return { error: 'Invalid characters in expression', result: null };
    }
    // Use Function constructor for safe math evaluation (no access to globals)
    const result = new Function(`"use strict"; return (${sanitized})`)();
    if (typeof result !== 'number' || !isFinite(result)) {
      return { error: 'Invalid calculation result', result: null };
    }
    return { result: Number(result.toFixed(2)), expression: sanitized };
  } catch {
    return { error: 'Failed to evaluate expression', result: null };
  }
}

// Find extreme invoice execute function
async function executeFindExtremeInvoice(
  params: z.infer<typeof findExtremeInvoiceSchema>,
  workspaceId: string
) {
  const { type, limit = 1, supplierId, dateFrom, dateTo } = params;
  try {
    let query = db
      .selectFrom('invoices')
      .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
      .where('invoices.workspace_id', '=', workspaceId)
      .where('invoices.total_amount', 'is not', null)
      .where('invoices.status', '!=', 'archived');

    if (supplierId) {
      query = query.where('invoices.supplier_id', '=', supplierId);
    }
    if (dateFrom) {
      query = query.where('invoices.invoice_date', '>=', new Date(dateFrom));
    }
    if (dateTo) {
      query = query.where('invoices.invoice_date', '<=', new Date(dateTo));
    }

    const results = await query
      .select([
        'invoices.id',
        'invoices.total_amount',
        'invoices.currency',
        'invoices.invoice_date',
        sql<string>`invoices.extracted_data->>'invoiceNumber'`.as('invoice_number'),
        'suppliers.name as supplier_name',
      ])
      .orderBy(sql`invoices.total_amount::numeric`, type === 'highest' ? 'desc' : 'asc')
      .limit(limit)
      .execute();

    return {
      results: results.map(r => ({
        invoiceId: r.id,
        invoiceNumber: r.invoice_number,
        supplierName: r.supplier_name,
        totalAmount: parseFloat(String(r.total_amount || '0')),
        currency: r.currency,
        date: r.invoice_date?.toISOString().split('T')[0],
      })),
      type,
      count: results.length,
    };
  } catch (error) {
    console.error('findExtremeInvoice error:', error);
    return { error: 'Failed to query invoices', results: [] };
  }
}

// Aggregate spending execute function
async function executeAggregateSpending(
  params: z.infer<typeof aggregateSpendingSchema>,
  workspaceId: string
) {
  const { groupBy, dateFrom, dateTo, limit = 10 } = params;
  try {
    let baseQuery = db
      .selectFrom('invoices')
      .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
      .where('invoices.workspace_id', '=', workspaceId)
      .where('invoices.total_amount', 'is not', null)
      .where('invoices.status', '!=', 'archived');

    if (dateFrom) {
      baseQuery = baseQuery.where('invoices.invoice_date', '>=', new Date(dateFrom));
    }
    if (dateTo) {
      baseQuery = baseQuery.where('invoices.invoice_date', '<=', new Date(dateTo));
    }

    if (groupBy === 'supplier') {
      const results = await baseQuery
        .select([
          'suppliers.name as group_name',
          sql<string>`sum(invoices.total_amount::numeric)`.as('total'),
          sql<number>`count(*)::int`.as('invoice_count'),
        ])
        .groupBy('suppliers.name')
        .orderBy(sql`sum(invoices.total_amount::numeric)`, 'desc')
        .limit(limit)
        .execute();

      return {
        groupBy,
        results: results.map(r => ({
          name: r.group_name || 'Unknown Supplier',
          total: parseFloat(String(r.total || '0')),
          invoiceCount: r.invoice_count,
        })),
      };
    } else {
      const dateFormat = groupBy === 'month' ? 'YYYY-MM' : 'YYYY';
      const results = await baseQuery
        .select([
          sql<string>`to_char(invoices.invoice_date, ${dateFormat})`.as('group_name'),
          sql<string>`sum(invoices.total_amount::numeric)`.as('total'),
          sql<number>`count(*)::int`.as('invoice_count'),
        ])
        .groupBy(sql`to_char(invoices.invoice_date, ${dateFormat})`)
        .orderBy('group_name', 'desc')
        .limit(limit)
        .execute();

      return {
        groupBy,
        results: results.map(r => ({
          period: r.group_name,
          total: parseFloat(String(r.total || '0')),
          invoiceCount: r.invoice_count,
        })),
      };
    }
  } catch (error) {
    console.error('aggregateSpending error:', error);
    return { error: 'Failed to aggregate spending', results: [] };
  }
}

// Get invoice details execute function
async function executeGetInvoiceDetails(
  params: z.infer<typeof getInvoiceDetailsSchema>,
  workspaceId: string
) {
  const { invoiceId, invoiceNumber } = params;
  try {
    let query = db
      .selectFrom('invoices')
      .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
      .leftJoin('documents', 'documents.id', 'invoices.document_id')
      .where('invoices.workspace_id', '=', workspaceId);

    if (invoiceId) {
      query = query.where('invoices.id', '=', invoiceId);
    } else if (invoiceNumber) {
      query = query.where(sql`invoices.extracted_data->>'invoiceNumber'`, 'ilike', `%${invoiceNumber}%`);
    } else {
      return { error: 'Either invoiceId or invoiceNumber is required', invoice: null };
    }

    const invoice = await query
      .select([
        'invoices.id',
        'invoices.extracted_data',
        'invoices.total_amount',
        'invoices.currency',
        'invoices.invoice_date',
        'invoices.due_date',
        'invoices.summary',
        'suppliers.name as supplier_name',
        'documents.filename',
      ])
      .executeTakeFirst();

    if (!invoice) {
      return { error: 'Invoice not found', invoice: null };
    }

    const extractedData = invoice.extracted_data as Record<string, unknown> | null;
    const supplier = extractedData?.supplier as { name?: string } | undefined;

    return {
      invoice: {
        id: invoice.id,
        invoiceNumber: extractedData?.invoiceNumber,
        supplierName: invoice.supplier_name || supplier?.name,
        totalAmount: parseFloat(String(invoice.total_amount || '0')),
        currency: invoice.currency,
        date: invoice.invoice_date?.toISOString().split('T')[0],
        dueDate: invoice.due_date?.toISOString().split('T')[0],
        summary: invoice.summary,
        lineItems: extractedData?.lineItems || [],
        subtotal: extractedData?.subtotal,
        taxAmount: extractedData?.taxAmount,
        discount: extractedData?.discount,
      },
    };
  } catch (error) {
    console.error('getInvoiceDetails error:', error);
    return { error: 'Failed to get invoice details', invoice: null };
  }
}

// Search invoices execute function
async function executeSearchInvoices(
  params: z.infer<typeof searchInvoicesSchema>,
  workspaceId: string
) {
  const { supplierName, dateFrom, dateTo, minAmount, maxAmount, limit = 10 } = params;
  try {
    let query = db
      .selectFrom('invoices')
      .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
      .where('invoices.workspace_id', '=', workspaceId)
      .where('invoices.status', '!=', 'archived');

    if (supplierName) {
      query = query.where('suppliers.name', 'ilike', `%${supplierName}%`);
    }
    if (dateFrom) {
      query = query.where('invoices.invoice_date', '>=', new Date(dateFrom));
    }
    if (dateTo) {
      query = query.where('invoices.invoice_date', '<=', new Date(dateTo));
    }
    if (minAmount !== undefined) {
      query = query.where(sql`invoices.total_amount::numeric`, '>=', minAmount);
    }
    if (maxAmount !== undefined) {
      query = query.where(sql`invoices.total_amount::numeric`, '<=', maxAmount);
    }

    const results = await query
      .select([
        'invoices.id',
        'invoices.total_amount',
        'invoices.currency',
        'invoices.invoice_date',
        sql<string>`invoices.extracted_data->>'invoiceNumber'`.as('invoice_number'),
        'suppliers.name as supplier_name',
      ])
      .orderBy('invoices.invoice_date', 'desc')
      .limit(limit)
      .execute();

    return {
      results: results.map(r => ({
        invoiceId: r.id,
        invoiceNumber: r.invoice_number,
        supplierName: r.supplier_name,
        totalAmount: parseFloat(String(r.total_amount || '0')),
        currency: r.currency,
        date: r.invoice_date?.toISOString().split('T')[0],
      })),
      count: results.length,
    };
  } catch (error) {
    console.error('searchInvoices error:', error);
    return { error: 'Failed to search invoices', results: [] };
  }
}

// Analyze line items execute function
async function executeAnalyzeLineItems(
  params: z.infer<typeof analyzeLineItemsSchema>,
  workspaceId: string
) {
  const { searchTerm, invoiceId, limit = 20 } = params;
  try {
    let query = db
      .selectFrom('invoices')
      .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
      .where('invoices.workspace_id', '=', workspaceId)
      .where('invoices.status', '!=', 'archived')
      .where('invoices.extracted_data', 'is not', null);

    if (invoiceId) {
      query = query.where('invoices.id', '=', invoiceId);
    }

    const invoices = await query
      .select([
        'invoices.id',
        'invoices.extracted_data',
        'invoices.currency',
        sql<string>`invoices.extracted_data->>'invoiceNumber'`.as('invoice_number'),
        'suppliers.name as supplier_name',
      ])
      .limit(100) // Limit invoices to scan
      .execute();

    const lineItems: Array<{
      invoiceId: string;
      invoiceNumber: string | null;
      supplierName: string | null;
      description: string;
      quantity: number | null;
      unitPrice: number | null;
      total: number;
      currency: string | null;
    }> = [];

    for (const inv of invoices) {
      const data = inv.extracted_data as { lineItems?: Array<{ description: string; quantity?: number; unitPrice?: number; total: number }> } | null;
      if (!data?.lineItems) continue;

      for (const item of data.lineItems) {
        if (searchTerm && !item.description.toLowerCase().includes(searchTerm.toLowerCase())) {
          continue;
        }
        lineItems.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoice_number,
          supplierName: inv.supplier_name,
          description: item.description,
          quantity: item.quantity ?? null,
          unitPrice: item.unitPrice ?? null,
          total: item.total,
          currency: inv.currency,
        });
        if (lineItems.length >= limit) break;
      }
      if (lineItems.length >= limit) break;
    }

    // Calculate summary stats if we have results
    const totalSpent = lineItems.reduce((sum, item) => sum + item.total, 0);

    return {
      lineItems,
      count: lineItems.length,
      totalSpent: Number(totalSpent.toFixed(2)),
      searchTerm: searchTerm || null,
    };
  } catch (error) {
    console.error('analyzeLineItems error:', error);
    return { error: 'Failed to analyze line items', lineItems: [] };
  }
}

/**
 * Get all available tools for chat, bound to a specific workspace
 */
export function getChatTools(workspaceId: string) {
  return {
    calculator: {
      description: 'Perform mathematical calculations. Use this for any arithmetic operations to ensure accuracy.',
      parameters: calculatorSchema,
      execute: async (params: z.infer<typeof calculatorSchema>) => executeCalculator(params),
    },
    findExtremeInvoice: {
      description: 'Find invoices with the highest or lowest total amounts. Use this when asked about maximum, minimum, highest, or lowest expenses/invoices.',
      parameters: findExtremeInvoiceSchema,
      execute: async (params: z.infer<typeof findExtremeInvoiceSchema>) => executeFindExtremeInvoice(params, workspaceId),
    },
    aggregateSpending: {
      description: 'Calculate total spending, grouped by supplier or time period. Use this for spending analysis questions.',
      parameters: aggregateSpendingSchema,
      execute: async (params: z.infer<typeof aggregateSpendingSchema>) => executeAggregateSpending(params, workspaceId),
    },
    getInvoiceDetails: {
      description: 'Get detailed information about a specific invoice by ID or invoice number. Use this when asked about specific invoice details.',
      parameters: getInvoiceDetailsSchema,
      execute: async (params: z.infer<typeof getInvoiceDetailsSchema>) => executeGetInvoiceDetails(params, workspaceId),
    },
    searchInvoices: {
      description: 'Search for invoices by supplier name, date range, or amount range. Use this to find invoices matching specific criteria.',
      parameters: searchInvoicesSchema,
      execute: async (params: z.infer<typeof searchInvoicesSchema>) => executeSearchInvoices(params, workspaceId),
    },
    analyzeLineItems: {
      description: 'Analyze line items across invoices to find specific items, compare prices, or identify spending patterns on particular products/services.',
      parameters: analyzeLineItemsSchema,
      execute: async (params: z.infer<typeof analyzeLineItemsSchema>) => executeAnalyzeLineItems(params, workspaceId),
    },
  };
}

export type ChatTools = ReturnType<typeof getChatTools>;
