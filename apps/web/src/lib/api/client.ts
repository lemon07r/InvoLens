const API_BASE = import.meta.env.PUBLIC_API_URL || 'http://localhost:3000';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

export interface Invoice {
  id: string;
  status: string;
  display_name: string | null;
  confidence: number | null;
  invoice_date: string | null;
  due_date: string | null;
  total_amount: string | null;
  currency: string | null;
  created_at: string;
  updated_at: string;
  filename: string;
  supplier_name: string | null;
  invoice_number: string | null;
  extracted_data?: ExtractedInvoiceData;
  summary?: string;
}

export interface ExtractedInvoiceData {
  invoiceNumber: string | null;
  purchaseOrderNumber?: string | null;
  date: string | null;
  dueDate: string | null;
  supplier: {
    name: string;
    address?: string;
    email?: string;
    phone?: string;
    taxId?: string;
  };
  buyer?: {
    name?: string;
    address?: string;
    email?: string;
    taxId?: string;
  };
  lineItems: Array<{
    description: string;
    quantity: number | null;
    unitPrice: number | null;
    total: number;
    category?: string;
  }>;
  subtotal: number | null;
  taxRate?: number;
  taxAmount: number | null;
  discount?: number;
  shippingAmount?: number;
  total: number;
  amountDue?: number;
  currency: string;
  paymentTerms?: string;
  paymentMethod?: string;
  bankDetails?: string;
  notes?: string;
}

export interface InvoiceListResponse {
  items: Invoice[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusCounts?: {
    validated: number;
    pending: number;
    failed: number;
    total: number;
  };
}

export interface UploadResult {
  invoiceId: string;
  documentId: string;
  status: 'success' | 'partial' | 'failed';
  filename: string;
  extractedData?: ExtractedInvoiceData;
  validation?: {
    isValid: boolean;
    mathReconciled: boolean;
    issues: Array<{ field: string; issue: string; severity: string }>;
  };
  error?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  sources?: ChatSource[];
}

export interface ChatSource {
  sourceIndex: number;
  invoiceId: string;
  invoiceNumber?: string;
  supplierName?: string;
  page: number | null;
  chunkType: string;
  relevanceScore: number;
  excerpt: string;
}

export type ChatMode = 'general' | 'citation-only';

export interface ChatResponse {
  response: string;
  sources: ChatSource[];
  sourceIndexMap: Record<number, { invoiceId: string; invoiceNumber?: string }>;
  toolsUsed?: string[];
  mode: ChatMode;
  sessionId?: string;
}

export interface ChatSession {
  id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExportField {
  id: string;
  label: string;
}

async function fetchApi<T>(
  endpoint: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  const url = `${API_BASE}${endpoint}`;
  
  try {
    const res = await fetch(url, {
      ...options,
      credentials: 'include',
      headers: {
        ...options?.headers,
      },
    });
    
    const data = await res.json();
    return data;
  } catch (error) {
    return {
      success: false,
      error: {
        code: 'NETWORK_ERROR',
        message: error instanceof Error ? error.message : 'Network error',
      },
    };
  }
}

// Upload a single file
export async function uploadSingleInvoice(file: File): Promise<ApiResponse<{ results: UploadResult[] }>> {
  const formData = new FormData();
  formData.append('files', file);
  
  return fetchApi('/api/upload', {
    method: 'POST',
    body: formData,
  });
}

// Upload multiple files (legacy - sends all at once)
export async function uploadInvoices(files: File[]): Promise<ApiResponse<{ results: UploadResult[] }>> {
  const formData = new FormData();
  files.forEach(f => formData.append('files', f));
  
  return fetchApi('/api/upload', {
    method: 'POST',
    body: formData,
  });
}

// Invoices
export async function getInvoices(params?: {
  page?: number;
  pageSize?: number;
  status?: string;
  search?: string;
}): Promise<ApiResponse<InvoiceListResponse>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', params.page.toString());
  if (params?.pageSize) query.set('pageSize', params.pageSize.toString());
  if (params?.status) query.set('status', params.status);
  if (params?.search) query.set('search', params.search);
  
  const queryStr = query.toString();
  return fetchApi(`/api/invoices${queryStr ? `?${queryStr}` : ''}`);
}

export async function getInvoice(id: string): Promise<ApiResponse<Invoice>> {
  return fetchApi(`/api/invoices/${id}`);
}

export async function updateInvoice(
  id: string,
  data: { displayName?: string; extractedData?: Partial<ExtractedInvoiceData>; status?: string }
): Promise<ApiResponse<Invoice>> {
  return fetchApi(`/api/invoices/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

export async function archiveInvoice(id: string): Promise<ApiResponse<{ id: string; status: string; archived: boolean }>> {
  return fetchApi(`/api/invoices/${id}`, {
    method: 'DELETE',
  });
}

export async function deleteInvoicePermanently(id: string): Promise<ApiResponse<{ id: string; deleted: boolean; permanent: boolean }>> {
  return fetchApi(`/api/invoices/${id}?permanent=true`, {
    method: 'DELETE',
  });
}

// Alias for backward compatibility - archives the invoice (soft delete)
export async function deleteInvoice(id: string): Promise<ApiResponse<{ id: string; status: string; archived: boolean }>> {
  return archiveInvoice(id);
}

export async function reprocessInvoice(id: string): Promise<ApiResponse<Invoice>> {
  return fetchApi(`/api/invoices/${id}/reprocess`, {
    method: 'POST',
  });
}

export async function requestAIEdit(
  id: string,
  instruction: string,
  currentData: Record<string, unknown>
): Promise<ApiResponse<{ suggestedData: ExtractedInvoiceData; instruction: string }>> {
  return fetchApi(`/api/invoices/${id}/ai-edit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instruction, currentData }),
  });
}

// Chat
export interface ChatRequestOptions {
  mode?: ChatMode;
  useTools?: boolean;
  sessionId?: string;
}

export async function sendChatMessage(
  message: string,
  history: Array<{ role: string; content: string }>,
  invoiceId?: string,
  options?: ChatRequestOptions
): Promise<ApiResponse<ChatResponse>> {
  return fetchApi('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ 
      message, 
      history, 
      invoiceId,
      sessionId: options?.sessionId,
      mode: options?.mode ?? 'general',
      useTools: options?.useTools ?? true,
    }),
  });
}

export async function getChatHistory(sessionId?: string): Promise<ApiResponse<{ messages: ChatMessage[] }>> {
  const query = sessionId ? `?sessionId=${sessionId}` : '';
  return fetchApi(`/api/chat/history${query}`);
}

export async function clearChatHistory(sessionId?: string): Promise<ApiResponse<{ success: boolean }>> {
  const query = sessionId ? `?sessionId=${sessionId}` : '';
  return fetchApi(`/api/chat/history${query}`, {
    method: 'DELETE',
  });
}

// Chat Sessions
export async function getChatSessions(limit?: number): Promise<ApiResponse<{ sessions: ChatSession[] }>> {
  const query = limit ? `?limit=${limit}` : '';
  return fetchApi(`/api/chat/sessions${query}`);
}

export async function createChatSession(title?: string): Promise<ApiResponse<{ session: ChatSession }>> {
  return fetchApi('/api/chat/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
}

export async function getChatSession(sessionId: string): Promise<ApiResponse<{ session: ChatSession; messages: ChatMessage[] }>> {
  return fetchApi(`/api/chat/sessions/${sessionId}`);
}

export async function updateChatSession(sessionId: string, title: string): Promise<ApiResponse<{ session: ChatSession }>> {
  return fetchApi(`/api/chat/sessions/${sessionId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
}

export async function deleteChatSession(sessionId: string): Promise<ApiResponse<{ message: string }>> {
  return fetchApi(`/api/chat/sessions/${sessionId}`, {
    method: 'DELETE',
  });
}

// Export
export async function getExportFields(): Promise<ApiResponse<{ fields: ExportField[] }>> {
  return fetchApi('/api/export/fields');
}

export async function exportInvoices(params: {
  fields: string[];
  dateFrom?: string;
  dateTo?: string;
  status?: string;
  expandLineItems?: boolean;
}): Promise<Blob | null> {
  const url = `${API_BASE}/api/export`;
  
  try {
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    
    if (!res.ok) {
      return null;
    }
    
    return res.blob();
  } catch {
    return null;
  }
}

// Health
export async function checkHealth(): Promise<ApiResponse<{
  status: string;
  timestamp: string;
  checks: Record<string, { status: string; latency?: number }>;
}>> {
  return fetchApi('/api/health');
}

// Auth
export async function login(
  email: string,
  password: string
): Promise<ApiResponse<{ user: AuthUser }>> {
  return fetchApi('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

export async function register(
  email: string,
  password: string,
  name?: string
): Promise<ApiResponse<{ user: AuthUser }>> {
  return fetchApi('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name }),
  });
}

export async function logout(): Promise<ApiResponse<{ message: string }>> {
  return fetchApi('/api/auth/logout', {
    method: 'POST',
  });
}

export async function getCurrentUser(): Promise<ApiResponse<{ user: AuthUser }>> {
  return fetchApi('/api/auth/me');
}
