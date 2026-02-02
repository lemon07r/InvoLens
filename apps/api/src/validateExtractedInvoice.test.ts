import { describe, expect, test } from 'bun:test';

import { validateExtractedInvoice } from '@involens/shared/schemas';

describe('validateExtractedInvoice', () => {
  test('reports math reconciliation warning when totals mismatch', () => {
    const result = validateExtractedInvoice({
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
      total: 25,
      amountDue: undefined,
      currency: 'USD',
      paymentTerms: undefined,
      paymentMethod: undefined,
      bankDetails: undefined,
      notes: undefined,
    });

    expect(result.isValid).toBe(true);
    expect(result.mathReconciled).toBe(false);
    expect(result.issues.some((i) => i.field === 'total' && i.severity === 'warning')).toBe(true);
  });
});
