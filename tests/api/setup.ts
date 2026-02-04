import { Hono } from 'hono';

export interface TestContext {
  baseUrl: string;
  authCookie: string | null;
}

export function createMockRequest(method: string, path: string, options?: {
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
}): Request {
  const url = `http://localhost:3000${path}`;
  const init: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  };

  if (options?.cookie) {
    (init.headers as Record<string, string>)['Cookie'] = options.cookie;
  }

  if (options?.body) {
    init.body = JSON.stringify(options.body);
  }

  return new Request(url, init);
}

export function generateTestEmail(): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(7);
  return `test_${timestamp}_${random}@example.com`;
}

export function generateTestPassword(): string {
  return `TestPass_${Date.now()}!`;
}

export const testData = {
  validInvoice: {
    invoiceNumber: 'TEST-001',
    purchaseOrderNumber: 'PO-123',
    date: '2026-01-15',
    dueDate: '2026-02-15',
    supplier: {
      name: 'Test Supplier Inc',
      address: '123 Test Street',
      email: 'test@supplier.com',
      phone: '555-0100',
      taxId: 'TAX-TEST-001',
    },
    buyer: {
      name: 'Test Buyer Corp',
      address: '456 Buyer Lane',
      email: 'ap@buyer.com',
      phone: '555-0200',
    },
    lineItems: [
      {
        description: 'Test Product A',
        quantity: 10,
        unitPrice: 25.00,
        total: 250.00,
        category: 'Products',
      },
      {
        description: 'Test Service B',
        quantity: 5,
        unitPrice: 50.00,
        total: 250.00,
        category: 'Services',
      },
    ],
    subtotal: 500.00,
    taxRate: 10,
    taxAmount: 50.00,
    discount: undefined,
    shippingAmount: undefined,
    total: 550.00,
    amountDue: 550.00,
    currency: 'USD',
    paymentTerms: 'Net 30',
    paymentMethod: 'Bank Transfer',
    bankDetails: 'Test Bank Account: 123456789',
    notes: 'Test invoice notes',
  },
};