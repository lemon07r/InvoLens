import { sql } from 'kysely';
import { generateText } from 'ai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { db } from '../db';
import { getAIServices, type AIServices } from '../lib/ai';
import { getChatSystemPrompt, createChatContextPrompt, sanitizeUserMessage, type ChatMode } from '../lib/ai/prompts';
import { getChatTools } from '../lib/ai/tools';
import { DEFAULT_WORKSPACE_ID } from '../lib/constants';

interface RetrievalOptions {
  query: string;
  workspaceId?: string;
  topK?: number;
  candidatePool?: number;
  filters?: {
    invoiceId?: string;
    supplierId?: string;
    dateFrom?: Date;
    dateTo?: Date;
  };
}

interface RetrievedChunk {
  chunkId: string;
  invoiceId: string;
  text: string;
  page: number | null;
  chunkType: string;
  relevanceScore: number;
  invoiceNumber?: string;
  supplierName?: string;
}

export async function retrieveWithReranking(
  aiServices: AIServices,
  options: RetrievalOptions
): Promise<RetrievedChunk[]> {
  const { 
    query, 
    workspaceId = DEFAULT_WORKSPACE_ID, 
    topK = 8, 
    candidatePool = 50, 
    filters 
  } = options;

  // Step 1: Generate query embedding
  console.log('[RAG] Step 1: Generating query embedding...');
  const embStart = Date.now();
  const queryEmbedding = await aiServices.embedding.embedText(query);
  console.log(`[RAG] Embedding done in ${Date.now() - embStart}ms`);

  // Step 2: Vector search for candidates
  console.log('[RAG] Step 2: Vector search...');
  const searchStart = Date.now();
  let baseQuery = db
    .selectFrom('invoice_chunks')
    .innerJoin('invoice_embeddings', 'invoice_embeddings.chunk_id', 'invoice_chunks.id')
    .innerJoin('invoices', 'invoices.id', 'invoice_chunks.invoice_id')
    .leftJoin('suppliers', 'suppliers.id', 'invoices.supplier_id')
    .where('invoices.workspace_id', '=', workspaceId);

  if (filters?.invoiceId) {
    baseQuery = baseQuery.where('invoices.id', '=', filters.invoiceId);
  }
  if (filters?.supplierId) {
    baseQuery = baseQuery.where('invoices.supplier_id', '=', filters.supplierId);
  }
  if (filters?.dateFrom) {
    baseQuery = baseQuery.where('invoices.invoice_date', '>=', filters.dateFrom);
  }
  if (filters?.dateTo) {
    baseQuery = baseQuery.where('invoices.invoice_date', '<=', filters.dateTo);
  }

  const embeddingVector = `[${queryEmbedding.join(',')}]`;
  
  const candidates = await baseQuery
    .select([
      'invoice_chunks.id as chunk_id',
      'invoice_chunks.invoice_id',
      'invoice_chunks.chunk_text as text',
      'invoice_chunks.page',
      'invoice_chunks.chunk_type',
      sql<string>`invoices.extracted_data->>'invoiceNumber'`.as('invoice_number'),
      'suppliers.name as supplier_name',
    ])
    .orderBy(sql`invoice_embeddings.embedding <=> ${embeddingVector}::vector`)
    .limit(candidatePool)
    .execute();

  console.log(`[RAG] Vector search done in ${Date.now() - searchStart}ms, found ${candidates.length} candidates`);

  if (candidates.length === 0) {
    return [];
  }

  // Step 3: Rerank with Qwen3-Reranker-8B
  console.log('[RAG] Step 3: Reranking...');
  try {
    const reranked = await aiServices.reranker.rerank(
      query,
      candidates.map(c => c.text),
      topK
    );

    // Step 4: Map back to full chunk data
    return reranked.map(r => ({
      chunkId: candidates[r.index].chunk_id,
      invoiceId: candidates[r.index].invoice_id,
      text: candidates[r.index].text,
      page: candidates[r.index].page,
      chunkType: candidates[r.index].chunk_type,
      relevanceScore: r.relevanceScore,
      invoiceNumber: candidates[r.index].invoice_number ?? undefined,
      supplierName: candidates[r.index].supplier_name ?? undefined,
    }));
  } catch (error) {
    console.error('Reranking failed, using vector search results:', error);
    // Fallback to vector search results without reranking
    return candidates.slice(0, topK).map((c, i) => ({
      chunkId: c.chunk_id,
      invoiceId: c.invoice_id,
      text: c.text,
      page: c.page,
      chunkType: c.chunk_type,
      relevanceScore: 1 - (i * 0.05), // Approximate score based on position
      invoiceNumber: c.invoice_number ?? undefined,
      supplierName: c.supplier_name ?? undefined,
    }));
  }
}

interface ChatResponse {
  response: string;
  sources: RetrievedChunk[];
  toolsUsed?: string[];
  securityWarnings?: string[];
}

export interface ChatOptions {
  mode?: ChatMode;
  useTools?: boolean;
}

// Timeout wrapper for async operations
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, operation: string): Promise<T> {
  const timeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`${operation} timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  return Promise.race([promise, timeout]);
}

export async function chatWithInvoices(
  userMessage: string,
  history: { role: 'user' | 'assistant'; content: string }[] = [],
  workspaceId: string = DEFAULT_WORKSPACE_ID,
  invoiceId?: string,
  options: ChatOptions = {}
): Promise<ChatResponse> {
  const { mode = 'general', useTools = true } = options;
  const aiServices = getAIServices();
  const CHAT_TIMEOUT_MS = parseInt(process.env.CHAT_TIMEOUT_MS || '45000'); // 45s default

  // Security: Sanitize user input and log warnings
  const { warnings: securityWarnings } = sanitizeUserMessage(userMessage);
  if (securityWarnings.length > 0) {
    console.warn('[RAG] Security warnings for message:', securityWarnings);
  }

  // Retrieve relevant chunks (with timeout - embedding API can be slow)
  const RETRIEVAL_TIMEOUT_MS = parseInt(process.env.RETRIEVAL_TIMEOUT_MS || '30000'); // 30s default
  const chunks = await withTimeout(
    retrieveWithReranking(aiServices, {
      query: userMessage,
      workspaceId,
      topK: invoiceId ? 5 : 10, // Fewer chunks needed for single invoice
      candidatePool: invoiceId ? 20 : 50,
      filters: invoiceId ? { invoiceId } : undefined,
    }),
    RETRIEVAL_TIMEOUT_MS,
    'Retrieval'
  );

  // Build context from chunks with source numbers for citation
  const context = chunks
    .map((c, i) => {
      const header = `[Source ${i + 1}] Invoice: ${c.invoiceNumber || c.invoiceId}${c.supplierName ? ` (${c.supplierName})` : ''}${c.page ? `, Page ${c.page}` : ''}`;
      return `${header}\n${c.text}`;
    })
    .join('\n\n---\n\n');

  // Build messages with mode-specific system prompt
  const systemPrompt = getChatSystemPrompt(mode);
  const messages: { role: 'user' | 'assistant' | 'system'; content: string }[] = [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: createChatContextPrompt(context, userMessage, mode) },
  ];

  // Get tools if enabled (bound to workspace)
  // Note: Tools are typed as 'any' to work around AI SDK v6 type complexity
  const tools = useTools ? getChatTools(workspaceId) as Record<string, unknown> : undefined;
  
  // Create provider for tool-enabled chat
  const chatBaseURL = process.env.CHAT_BASE_URL || 'https://ai.nahcrof.com/v1';
  const chatApiKey = process.env.CHAT_API_KEY || '';
  const chatModel = process.env.CHAT_MODEL || 'kimi-k2.5';
  
  const provider = createOpenAICompatible({
    name: 'chat-provider',
    baseURL: chatBaseURL,
    apiKey: chatApiKey,
  });

  const model = provider.chatModel(chatModel);

  // Chat with tools and timeout
  const toolsUsed: string[] = [];
  
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const generateOptions: any = {
    model,
    messages,
    tools,
    maxSteps: 5, // Allow up to 5 tool call steps
    onStepFinish: ({ toolCalls }: { toolCalls?: Array<{ toolName: string }> }) => {
      if (toolCalls) {
        for (const call of toolCalls) {
          toolsUsed.push(call.toolName);
          console.log(`[RAG] Tool called: ${call.toolName}`);
        }
      }
    },
  };
  
  const result = await withTimeout(
    generateText(generateOptions),
    CHAT_TIMEOUT_MS,
    'AI chat'
  );

  return {
    response: result.text,
    sources: chunks,
    toolsUsed: toolsUsed.length > 0 ? toolsUsed : undefined,
    securityWarnings: securityWarnings.length > 0 ? securityWarnings : undefined,
  };
}

// Generate embeddings for invoice chunks
export async function generateChunkEmbeddings(invoiceId: string): Promise<number> {
  const aiServices = getAIServices();

  // Get chunks without embeddings
  const chunks = await db
    .selectFrom('invoice_chunks')
    .leftJoin('invoice_embeddings', 'invoice_embeddings.chunk_id', 'invoice_chunks.id')
    .where('invoice_chunks.invoice_id', '=', invoiceId)
    .where('invoice_embeddings.id', 'is', null)
    .select(['invoice_chunks.id', 'invoice_chunks.chunk_text'])
    .execute();

  if (chunks.length === 0) {
    return 0;
  }

  // Generate embeddings in batches
  const batchSize = 10;
  let generated = 0;

  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize);
    const texts = batch.map(c => c.chunk_text);
    
    const embeddings = await aiServices.embedding.embedMany(texts);
    
    // Insert embeddings
    const values = batch.map((chunk, idx) => ({
      chunk_id: chunk.id,
      embedding_model: aiServices.embedding.getModel(),
      embedding: `[${embeddings[idx].join(',')}]`,
    }));

    await db.insertInto('invoice_embeddings').values(values).execute();
    generated += batch.length;
  }

  return generated;
}

// ============================================
// Chat Session Management
// ============================================

// Create a new chat session
export async function createChatSession(
  workspaceId: string,
  title?: string
): Promise<{ id: string; title: string | null; created_at: Date; updated_at: Date }> {
  const [session] = await db
    .insertInto('chat_sessions')
    .values({
      workspace_id: workspaceId,
      title: title || null,
    })
    .returning(['id', 'title', 'created_at', 'updated_at'])
    .execute();

  return session;
}

// Get all chat sessions for a workspace
export async function getChatSessions(
  workspaceId: string,
  limit: number = 50
) {
  return db
    .selectFrom('chat_sessions')
    .where('workspace_id', '=', workspaceId)
    .select(['id', 'title', 'created_at', 'updated_at'])
    .orderBy('updated_at', 'desc')
    .limit(limit)
    .execute();
}

// Get a single chat session by ID
export async function getChatSession(
  sessionId: string,
  workspaceId: string
) {
  return db
    .selectFrom('chat_sessions')
    .where('id', '=', sessionId)
    .where('workspace_id', '=', workspaceId)
    .select(['id', 'title', 'created_at', 'updated_at'])
    .executeTakeFirst();
}

// Update chat session (title, updated_at)
export async function updateChatSession(
  sessionId: string,
  workspaceId: string,
  updates: { title?: string }
) {
  const [session] = await db
    .updateTable('chat_sessions')
    .set({
      ...updates,
      updated_at: new Date(),
    })
    .where('id', '=', sessionId)
    .where('workspace_id', '=', workspaceId)
    .returning(['id', 'title', 'created_at', 'updated_at'])
    .execute();

  return session;
}

// Delete a chat session (cascades to messages)
export async function deleteChatSession(
  sessionId: string,
  workspaceId: string
) {
  await db
    .deleteFrom('chat_sessions')
    .where('id', '=', sessionId)
    .where('workspace_id', '=', workspaceId)
    .execute();
}

// Touch session (update updated_at timestamp)
async function touchSession(sessionId: string) {
  await db
    .updateTable('chat_sessions')
    .set({ updated_at: new Date() })
    .where('id', '=', sessionId)
    .execute();
}

// ============================================
// Chat Message Management
// ============================================

// Save chat message to history
export async function saveChatMessage(
  workspaceId: string,
  role: 'user' | 'assistant',
  content: string,
  sources?: RetrievedChunk[],
  sessionId?: string
): Promise<string> {
  const [message] = await db
    .insertInto('chat_messages')
    .values({
      workspace_id: workspaceId,
      session_id: sessionId || null,
      role,
      content,
      sources: sources ? JSON.stringify(sources) : null,
    })
    .returning('id')
    .execute();

  // Update session's updated_at timestamp
  if (sessionId) {
    await touchSession(sessionId);
  }

  return message.id;
}

// Get chat history for a session
export async function getChatHistory(
  workspaceId: string = DEFAULT_WORKSPACE_ID,
  limit: number = 50,
  sessionId?: string
) {
  let query = db
    .selectFrom('chat_messages')
    .where('workspace_id', '=', workspaceId);

  if (sessionId) {
    query = query.where('session_id', '=', sessionId);
  }

  return query
    .select(['id', 'role', 'content', 'sources', 'created_at'])
    .orderBy('created_at', 'desc')
    .limit(limit)
    .execute();
}

// Clear chat history (for a session or all)
export async function clearChatHistory(
  workspaceId: string = DEFAULT_WORKSPACE_ID,
  sessionId?: string
) {
  let query = db
    .deleteFrom('chat_messages')
    .where('workspace_id', '=', workspaceId);

  if (sessionId) {
    query = query.where('session_id', '=', sessionId);
  }

  await query.execute();
}

// Generate title for a chat session based on first message
export async function generateSessionTitle(firstMessage: string): Promise<string> {
  // Simple title generation: take first 50 chars of the message
  const title = firstMessage.trim().substring(0, 50);
  return title.length < firstMessage.trim().length ? `${title}...` : title;
}
