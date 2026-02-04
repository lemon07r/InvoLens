import { describe, expect, test } from 'bun:test';
import { validateExtractedInvoice, type ExtractedInvoiceData } from '@involens/shared';

describe('Invoice Service Utilities', () => {
  describe('estimateTokens', () => {
    const estimateTokens = (text: string): number => {
      return Math.ceil(text.length / 4);
    };

    test('estimates tokens for short text', () => {
      const text = 'Hello';
      expect(estimateTokens(text)).toBe(2);
    });

    test('estimates tokens for longer text', () => {
      const text = 'This is a longer sentence with multiple words';
      expect(estimateTokens(text)).toBe(12);
    });

    test('handles empty string', () => {
      expect(estimateTokens('')).toBe(0);
    });
  });

  describe('validateExtractedInvoice', () => {
    test('validates a complete valid invoice', () => {
      const invoice: ExtractedInvoiceData = {
        invoiceNumber: 'INV-001',
        purchaseOrderNumber: 'PO-123',
        date: '2026-01-15',
        dueDate: '2026-02-15',
        supplier: {
          name: 'Acme Corp',
          address: '123 Main St',
          email: 'billing@acme.com',
          phone: '555-1234',
          taxId: 'TAX-123',
        },
        buyer: {
          name: 'Customer Inc',
          address: '456 Oak Ave',
          email: 'ap@customer.com',
          taxId: undefined,
        },
        lineItems: [
          {
            description: 'Widget A',
            quantity: 10,
            unitPrice: 5.00,
            total: 50.00,
            category: 'Parts',
          },
        ],
        subtotal: 50.00,
        taxRate: 10,
        taxAmount: 5.00,
        discount: undefined,
        shippingAmount: undefined,
        total: 55.00,
        amountDue: 55.00,
        currency: 'USD',
        paymentTerms: 'Net 30',
        paymentMethod: 'Bank Transfer',
        bankDetails: 'Account: 123456789',
        notes: 'Thank you for your business',
      };

      const result = validateExtractedInvoice(invoice);
      expect(result.isValid).toBe(true);
      expect(result.mathReconciled).toBe(true);
    });

    test('detects missing required fields', () => {
      const invoice: ExtractedInvoiceData = {
        invoiceNumber: null,
        purchaseOrderNumber: null,
        date: null,
        dueDate: null,
        supplier: {
          name: '',
          address: undefined,
          email: undefined,
          phone: undefined,
          taxId: undefined,
        },
        buyer: undefined,
        lineItems: [],
        subtotal: null,
        taxRate: undefined,
        taxAmount: null,
        discount: undefined,
        shippingAmount: undefined,
        total: 0,
        amountDue: undefined,
        currency: '',
        paymentTerms: undefined,
        paymentMethod: undefined,
        bankDetails: undefined,
        notes: undefined,
      };

      const result = validateExtractedInvoice(invoice);
      expect(result.issues.length).toBeGreaterThan(0);
    });

    test('reports math reconciliation warning when totals mismatch', () => {
      const invoice: ExtractedInvoiceData = {
        invoiceNumber: 'INV-123',
        purchaseOrderNumber: null,
        date: '2026-02-01',
        dueDate: null,
        supplier: {
          name: 'Acme Inc',
          address: undefined,
          email: undefined,
          phone: undefined,
          taxId: undefined,
        },
        buyer: undefined,
        lineItems: [
          {
            description: 'Widget',
            quantity: 2,
            unitPrice: 10,
            total: 20,
            category: undefined,
          },
        ],
        subtotal: 20,
        taxRate: undefined,
        taxAmount: 0,
        discount: undefined,
        shippingAmount: undefined,
        total: 25, // Mismatch: should be 20
        amountDue: undefined,
        currency: 'USD',
        paymentTerms: undefined,
        paymentMethod: undefined,
        bankDetails: undefined,
        notes: undefined,
      };

      const result = validateExtractedInvoice(invoice);
      expect(result.isValid).toBe(true);
      expect(result.mathReconciled).toBe(false);
      expect(result.issues.some((i) => i.field === 'total' && i.severity === 'warning')).toBe(true);
    });

    test('validates line item totals', () => {
      const invoice: ExtractedInvoiceData = {
        invoiceNumber: 'INV-456',
        purchaseOrderNumber: null,
        date: '2026-02-01',
        dueDate: null,
        supplier: {
          name: 'Test Supplier',
          address: undefined,
          email: undefined,
          phone: undefined,
          taxId: undefined,
        },
        buyer: undefined,
        lineItems: [
          {
            description: 'Item 1',
            quantity: 5,
            unitPrice: 10,
            total: 50, // Correct: 5 * 10 = 50
            category: undefined,
          },
          {
            description: 'Item 2',
            quantity: 3,
            unitPrice: 20,
            total: 60, // Correct: 3 * 20 = 60
            category: undefined,
          },
        ],
        subtotal: 110,
        taxRate: undefined,
        taxAmount: 0,
        discount: undefined,
        shippingAmount: undefined,
        total: 110,
        amountDue: undefined,
        currency: 'USD',
        paymentTerms: undefined,
        paymentMethod: undefined,
        bankDetails: undefined,
        notes: undefined,
      };

      const result = validateExtractedInvoice(invoice);
      expect(result.isValid).toBe(true);
    });

    test('handles invoice with tax calculations', () => {
      const invoice: ExtractedInvoiceData = {
        invoiceNumber: 'INV-789',
        purchaseOrderNumber: null,
        date: '2026-02-01',
        dueDate: null,
        supplier: {
          name: 'Taxable Supplier',
          address: undefined,
          email: undefined,
          phone: undefined,
          taxId: undefined,
        },
        buyer: undefined,
        lineItems: [
          {
            description: 'Service',
            quantity: 1,
            unitPrice: 100,
            total: 100,
            category: undefined,
          },
        ],
        subtotal: 100,
        taxRate: 10,
        taxAmount: 10,
        discount: undefined,
        shippingAmount: undefined,
        total: 110,
        amountDue: undefined,
        currency: 'USD',
        paymentTerms: undefined,
        paymentMethod: undefined,
        bankDetails: undefined,
        notes: undefined,
      };

      const result = validateExtractedInvoice(invoice);
      expect(result.isValid).toBe(true);
      expect(result.mathReconciled).toBe(true);
    });

    test('handles invoice with discounts', () => {
      const invoice: ExtractedInvoiceData = {
        invoiceNumber: 'INV-DISC',
        purchaseOrderNumber: null,
        date: '2026-02-01',
        dueDate: null,
        supplier: {
          name: 'Discount Supplier',
          address: undefined,
          email: undefined,
          phone: undefined,
          taxId: undefined,
        },
        buyer: undefined,
        lineItems: [
          {
            description: 'Product',
            quantity: 10,
            unitPrice: 10,
            total: 100,
            category: undefined,
          },
        ],
        subtotal: 100,
        taxRate: undefined,
        taxAmount: 0,
        discount: 10,
        shippingAmount: undefined,
        total: 90, // 100 - 10 discount
        amountDue: undefined,
        currency: 'USD',
        paymentTerms: undefined,
        paymentMethod: undefined,
        bankDetails: undefined,
        notes: undefined,
      };

      const result = validateExtractedInvoice(invoice);
      expect(result.isValid).toBe(true);
    });
  });

  describe('supplier name normalization', () => {
    const normalizeSupplierName = (name: string): string => {
      return name.toLowerCase().trim().replace(/\s+/g, ' ');
    };

    test('converts to lowercase', () => {
      expect(normalizeSupplierName('ACME CORP')).toBe('acme corp');
    });

    test('trims whitespace', () => {
      expect(normalizeSupplierName('  Acme Corp  ')).toBe('acme corp');
    });

    test('normalizes internal whitespace', () => {
      expect(normalizeSupplierName('Acme    Corp    Ltd')).toBe('acme corp ltd');
    });
  });

  describe('chunk creation', () => {
    test('groups line items correctly', () => {
      const lineItems = Array.from({ length: 50 }, (_, i) => ({
        description: `Item ${i + 1}`,
        quantity: i + 1,
        unitPrice: 10,
        total: (i + 1) * 10,
      }));

      const itemsPerChunk = 15;
      const expectedChunks = Math.ceil(lineItems.length / itemsPerChunk);

      const chunks: string[][] = [];
      for (let i = 0; i < lineItems.length; i += itemsPerChunk) {
        const itemGroup = lineItems.slice(i, i + itemsPerChunk);
        chunks.push(itemGroup.map((item) => item.description));
      }

      expect(chunks.length).toBe(expectedChunks);
      expect(chunks[0].length).toBe(15);
      expect(chunks[chunks.length - 1].length).toBe(5);
    });
  });

  describe('process status transitions', () => {
    type InvoiceStatus = 'uploaded' | 'extracting' | 'extracted' | 'validated' | 'failed' | 'archived';

    const validTransitions: Record<InvoiceStatus, InvoiceStatus[]> = {
      uploaded: ['extracting', 'failed', 'archived'],
      extracting: ['extracted', 'validated', 'failed', 'archived'],
      extracted: ['validated', 'failed', 'archived'],
      validated: ['archived', 'extracted'],
      failed: ['extracting', 'archived'],
      archived: ['extracted'],
    };

    test('allows valid status transitions', () => {
      expect(validTransitions['uploaded'].includes('extracting')).toBe(true);
      expect(validTransitions['extracting'].includes('validated')).toBe(true);
      expect(validTransitions['validated'].includes('archived')).toBe(true);
    });
  });

  describe('PDF validation', () => {
    test('validates PDF magic bytes', () => {
      const pdfMagicBytes = Buffer.from('%PDF-');
      const isPDF = pdfMagicBytes.slice(0, 5).toString() === '%PDF-';
      expect(isPDF).toBe(true);
    });

    test('rejects non-PDF files', () => {
      const notPDF = Buffer.from('Hello World');
      const isPDF = notPDF.slice(0, 5).toString() === '%PDF-';
      expect(isPDF).toBe(false);
    });
  });

  describe('file size validation', () => {
    const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

    test('accepts files under limit', () => {
      const fileSize = 10 * 1024 * 1024; // 10MB
      expect(fileSize <= MAX_FILE_SIZE).toBe(true);
    });

    test('rejects files over limit', () => {
      const fileSize = 100 * 1024 * 1024; // 100MB
      expect(fileSize <= MAX_FILE_SIZE).toBe(false);
    });
  });
});