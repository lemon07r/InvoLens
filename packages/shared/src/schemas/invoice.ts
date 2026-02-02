import { z } from 'zod';

export const lineItemSchema = z.object({
  description: z.string().describe('Description of the item or service'),
  quantity: z.number().nullable().describe('Quantity of items'),
  unitPrice: z.number().nullable().describe('Price per unit'),
  total: z.number().describe('Total for this line item'),
  category: z.string().optional().describe('Category'),
});

export const supplierSchema = z.object({
  name: z.string().describe('Supplier/vendor company name'),
  address: z.string().optional().describe('Full address'),
  email: z.string().email().optional().describe('Contact email'),
  phone: z.string().optional().describe('Contact phone'),
  taxId: z.string().optional().describe('Tax ID / VAT number'),
});

export const buyerSchema = z.object({
  name: z.string().optional().describe('Buyer/customer company name'),
  address: z.string().optional().describe('Billing address'),
  email: z.string().email().optional().describe('Contact email'),
  taxId: z.string().optional().describe('Buyer tax ID / VAT number'),
});

export const invoiceExtractionSchema = z.object({
  invoiceNumber: z.string().nullable().describe('Invoice number/ID'),
  purchaseOrderNumber: z.string().nullable().optional().describe('PO number if referenced'),
  date: z.string().nullable().describe('Invoice date (YYYY-MM-DD)'),
  dueDate: z.string().nullable().describe('Due date (YYYY-MM-DD)'),
  
  supplier: supplierSchema,
  buyer: buyerSchema.optional().describe('Buyer/customer details if present'),
  
  lineItems: z.array(lineItemSchema).describe('List of line items'),
  
  subtotal: z.number().nullable().describe('Subtotal before tax'),
  taxRate: z.number().optional().describe('Tax rate as decimal (0.20 for 20%)'),
  taxAmount: z.number().nullable().describe('Total tax amount'),
  discount: z.number().optional().describe('Discount amount (positive number)'),
  shippingAmount: z.number().optional().describe('Shipping/freight charges'),
  total: z.number().describe('Grand total'),
  amountDue: z.number().optional().describe('Amount due (if different from total, e.g., partial payment)'),
  
  currency: z.string().length(3).describe('ISO 4217 currency code'),
  paymentTerms: z.string().optional().describe('Payment terms (Net 30, etc.)'),
  paymentMethod: z.string().optional().describe('Accepted payment methods'),
  bankDetails: z.string().optional().describe('Bank account details for payment'),
  notes: z.string().optional().describe('Additional notes or comments'),
});

export type LineItem = z.infer<typeof lineItemSchema>;
export type Supplier = z.infer<typeof supplierSchema>;
export type Buyer = z.infer<typeof buyerSchema>;
export type ExtractedInvoiceData = z.infer<typeof invoiceExtractionSchema>;

export interface ValidationIssue {
  field: string;
  issue: string;
  severity: 'error' | 'warning';
}

export interface InvoiceValidationResult {
  isValid: boolean;
  mathReconciled: boolean;
  issues: ValidationIssue[];
}

export function validateExtractedInvoice(data: ExtractedInvoiceData): InvoiceValidationResult {
  const issues: ValidationIssue[] = [];
  
  // Math reconciliation
  const lineItemsTotal = data.lineItems.reduce((sum, item) => sum + (item.total || 0), 0);
  const calculatedTotal = 
    lineItemsTotal 
    + (data.taxAmount || 0) 
    - (data.discount || 0) 
    + (data.shippingAmount || 0);
  const tolerance = 0.02; // Allow 2 cents tolerance for rounding
  const mathReconciled = Math.abs(calculatedTotal - data.total) <= tolerance;
  
  if (!mathReconciled) {
    issues.push({
      field: 'total',
      issue: `Calculated (${calculatedTotal.toFixed(2)}) != extracted (${data.total.toFixed(2)})`,
      severity: 'warning',
    });
  }
  
  // Check line items math
  for (let i = 0; i < data.lineItems.length; i++) {
    const item = data.lineItems[i];
    if (item.quantity !== null && item.unitPrice !== null) {
      const expectedTotal = item.quantity * item.unitPrice;
      if (Math.abs(expectedTotal - item.total) > tolerance) {
        issues.push({
          field: `lineItems[${i}].total`,
          issue: `qty*price (${expectedTotal.toFixed(2)}) != total (${item.total.toFixed(2)})`,
          severity: 'warning',
        });
      }
    }
  }
  
  // Required field checks
  if (!data.invoiceNumber) {
    issues.push({ field: 'invoiceNumber', issue: 'Missing', severity: 'warning' });
  }
  if (!data.supplier.name) {
    issues.push({ field: 'supplier.name', issue: 'Missing', severity: 'error' });
  }
  if (!data.date) {
    issues.push({ field: 'date', issue: 'Missing', severity: 'warning' });
  }
  if (data.lineItems.length === 0) {
    issues.push({ field: 'lineItems', issue: 'No line items found', severity: 'warning' });
  }
  
  return {
    isValid: !issues.some(i => i.severity === 'error'),
    mathReconciled,
    issues,
  };
}
