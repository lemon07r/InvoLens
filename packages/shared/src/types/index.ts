// Invoice status enum
export type InvoiceStatus = 
  | 'uploaded'
  | 'extracting'
  | 'extracted'
  | 'validated'
  | 'failed'
  | 'archived';

// Chunk types for RAG
export type ChunkType = 
  | 'page_text'
  | 'header'
  | 'totals'
  | 'line_items_group';

// PDF extraction tier
export type ExtractionTier = 1 | 2;
export type ExtractionMethod = 'unpdf' | 'vision';

// API response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

// Invoice list item (for list views)
export interface InvoiceListItem {
  id: string;
  filename: string;
  supplierName: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  total: number | null;
  currency: string | null;
  status: InvoiceStatus;
  confidence: number | null;
  createdAt: string;
}

// Full invoice with extracted data
export interface Invoice extends InvoiceListItem {
  documentId: string;
  supplierId: string | null;
  extractedData: Record<string, unknown> | null;
  summary: string | null;
  dueDate: string | null;
  updatedAt: string;
}

// Chat message
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: ChatSource[];
  createdAt: string;
}

export interface ChatSource {
  invoiceId: string;
  chunkId: string;
  page: number | null;
  text: string;
  relevanceScore: number;
}

// Upload progress
export interface UploadProgress {
  fileId: string;
  filename: string;
  status: 'uploading' | 'processing' | 'extracting' | 'complete' | 'error';
  progress: number;
  error?: string;
}

// Export configuration
export interface ExportConfig {
  fields: string[];
  dateFrom?: string;
  dateTo?: string;
  supplierIds?: string[];
  format: 'csv';
}

// Analytics types
export interface AnalyticsSummary {
  totalInvoices: number;
  totalAmount: number;
  averageAmount: number;
  currencyBreakdown: Record<string, number>;
  statusBreakdown: Record<InvoiceStatus, number>;
}

export interface SpendingTrend {
  period: string;
  total: number;
  count: number;
}

export interface SupplierSpend {
  supplierId: string;
  supplierName: string;
  totalAmount: number;
  invoiceCount: number;
}
