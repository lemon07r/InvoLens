import { getAIServices, type AIServices } from './index';
import { invoiceExtractionSchema, type ExtractedInvoiceData } from '@involens/shared';
import { EXTRACTION_SYSTEM_PROMPT, createExtractionPrompt } from './prompts';

// Extraction timeout (default 60 seconds)
const EXTRACTION_TIMEOUT_MS = parseInt(process.env.EXTRACTION_TIMEOUT_MS || '60000', 10);

/**
 * Extract invoice data using AI with fallback JSON parsing
 * Since Kimi K2.5 doesn't support structured outputs, we parse JSON manually
 */
export async function extractInvoiceWithAI(
  text: string,
  aiServices?: AIServices
): Promise<ExtractedInvoiceData> {
  const ai = aiServices || getAIServices();
  
  const systemPrompt = `${EXTRACTION_SYSTEM_PROMPT}

IMPORTANT: Return a JSON object with EXACTLY these field names:
{
  "invoiceNumber": string | null,
  "date": string | null (YYYY-MM-DD format),
  "dueDate": string | null (YYYY-MM-DD format),
  "supplier": {
    "name": string,
    "address": string | null,
    "email": string | null,
    "phone": string | null,
    "taxId": string | null
  },
  "buyer": {
    "name": string | null,
    "address": string | null
  } | null,
  "lineItems": [
    {
      "description": string,
      "quantity": number | null,
      "unitPrice": number | null,
      "total": number
    }
  ],
  "subtotal": number | null,
  "taxAmount": number | null,
  "taxRate": number | null,
  "discount": number | null,
  "total": number,
  "currency": string (3-letter ISO code like USD, CAD, EUR)
}`;

  const prompt = createExtractionPrompt(text);
  
  // Add timeout to prevent stuck extractions
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('AI extraction timed out')), EXTRACTION_TIMEOUT_MS);
  });
  
  const result = await Promise.race([
    ai.chat.generateText(prompt, systemPrompt),
    timeoutPromise
  ]);
  
  // Extract JSON from response
  const jsonMatch = result.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No JSON found in AI response');
  }
  
  const rawData = JSON.parse(jsonMatch[0]);
  
  // Map and normalize the response to our schema
  const normalized = normalizeExtractedData(rawData);
  
  // Remove null values for optional fields (Zod optional doesn't accept null)
  const cleaned = removeNulls(normalized);
  
  // Validate with Zod
  const validated = invoiceExtractionSchema.parse(cleaned);
  
  return validated;
}

// Fields that are nullable (can be null) vs optional (can be undefined)
const NULLABLE_FIELDS = new Set([
  'invoiceNumber', 'purchaseOrderNumber', 'date', 'dueDate',
  'subtotal', 'taxAmount', 'quantity', 'unitPrice'
]);

/**
 * Recursively remove null values from object for optional fields only
 * Nullable fields keep their null values
 */
function removeNulls(obj: Record<string, unknown>, path: string[] = []): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const currentPath = [...path, key];
    const fieldName = currentPath[currentPath.length - 1];
    
    if (value === null) {
      // Keep null for nullable fields, skip for optional fields
      if (NULLABLE_FIELDS.has(fieldName)) {
        result[key] = null;
      }
      continue;
    }
    if (Array.isArray(value)) {
      result[key] = value.map(item => 
        typeof item === 'object' && item !== null 
          ? removeNulls(item as Record<string, unknown>, currentPath) 
          : item
      );
    } else if (typeof value === 'object') {
      result[key] = removeNulls(value as Record<string, unknown>, currentPath);
    } else {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Normalize AI response to match our schema
 * Handles various field name variations
 */
function normalizeExtractedData(raw: Record<string, unknown>): Record<string, unknown> {
  // Helper to get value from multiple possible keys
  const getField = (keys: string[], defaultValue: unknown = null) => {
    for (const key of keys) {
      if (raw[key] !== undefined) return raw[key];
    }
    return defaultValue;
  };

  // Normalize supplier
  let supplier = raw.supplier as Record<string, unknown> | undefined;
  if (!supplier || typeof supplier !== 'object') {
    supplier = {
      name: getField(['sellerName', 'vendorName', 'supplierName', 'companyName'], '') as string,
      address: getField(['sellerAddress', 'vendorAddress', 'supplierAddress']),
      email: getField(['sellerEmail', 'vendorEmail', 'supplierEmail']),
      phone: getField(['sellerPhone', 'vendorPhone', 'supplierPhone']),
      taxId: getField(['sellerTaxId', 'vendorTaxId', 'supplierTaxId', 'gstin', 'vatNumber', 'taxId']),
    };
  }

  // Normalize buyer
  let buyer = raw.buyer as Record<string, unknown> | undefined;
  if (!buyer || typeof buyer !== 'object') {
    const buyerName = getField(['billToName', 'buyerName', 'customerName', 'clientName']);
    const buyerAddress = getField(['billToAddress', 'buyerAddress', 'customerAddress', 'clientAddress']);
    if (buyerName || buyerAddress) {
      buyer = { name: buyerName, address: buyerAddress };
    }
  }

  // Normalize line items
  let lineItems = raw.lineItems as unknown[];
  if (!Array.isArray(lineItems)) {
    lineItems = raw.items as unknown[] || [];
  }
  lineItems = lineItems.map((item: unknown) => {
    const i = item as Record<string, unknown>;
    return {
      description: i.description || i.name || i.item || '',
      quantity: i.quantity ?? i.qty ?? null,
      unitPrice: i.unitPrice ?? i.price ?? i.rate ?? null,
      total: i.total ?? i.amount ?? i.lineTotal ?? 0,
    };
  });

  // Normalize dates
  const normalizeDate = (value: unknown): string | null => {
    if (!value) return null;
    const str = String(value);
    // Already in YYYY-MM-DD format
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    // Try to parse other formats
    const date = new Date(str);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0];
    }
    return null;
  };

  // Normalize tax rate to decimal (0.20 for 20%)
  // AI may return 13 (percent) or 0.13 (decimal), we need decimal
  const normalizeTaxRate = (value: unknown): number | null => {
    if (value === null || value === undefined) return null;
    const num = Number(value);
    if (isNaN(num)) return null;
    // If value > 1, assume it's a percentage and convert to decimal
    // e.g., 13 -> 0.13, 20 -> 0.20
    return num > 1 ? num / 100 : num;
  };

  return {
    invoiceNumber: getField(['invoiceNumber', 'invoiceNo', 'invoiceId', 'number']),
    purchaseOrderNumber: getField(['purchaseOrderNumber', 'poNumber', 'po']),
    date: normalizeDate(getField(['date', 'invoiceDate'])),
    dueDate: normalizeDate(getField(['dueDate', 'paymentDueDate'])),
    supplier,
    buyer,
    lineItems,
    subtotal: getField(['subtotal', 'subTotal']),
    taxRate: normalizeTaxRate(getField(['taxRate', 'vatRate'])),
    taxAmount: getField(['taxAmount', 'tax', 'vat', 'gst', 'hst']),
    discount: getField(['discount', 'discountAmount']),
    shippingAmount: getField(['shippingAmount', 'shipping', 'freight']),
    total: getField(['total', 'grandTotal', 'totalAmount', 'invoiceTotal']),
    amountDue: getField(['amountDue', 'balanceDue']),
    currency: getField(['currency', 'currencyCode'], 'USD'),
    paymentTerms: getField(['paymentTerms', 'terms']),
    paymentMethod: getField(['paymentMethod']),
    bankDetails: getField(['bankDetails', 'bankInfo']),
    notes: getField(['notes', 'comments', 'remarks']),
  };
}
