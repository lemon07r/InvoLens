import { createChatClient, type ChatClient } from './clients/chat-client';
import { createEmbeddingClient, type EmbeddingClient } from './clients/embedding-client';
import { createRerankerClient, type RerankerClient } from './clients/reranker-client';

/**
 * AI Services interface - explicitly defined to avoid circular reference
 */
export interface AIServices {
  chat: ChatClient;
  extraction: ChatClient;
  embedding: EmbeddingClient;
  reranker: RerankerClient;
}

// Singleton instance for AI services
let _aiServicesInstance: AIServices | null = null;

/**
 * Get or create AI services singleton.
 * Uses lazy initialization to avoid creating clients until needed.
 * The singleton pattern avoids recreating HTTP clients on every call.
 */
export function getAIServices(): AIServices {
  if (!_aiServicesInstance) {
    _aiServicesInstance = createAIServices();
  }
  return _aiServicesInstance;
}

/**
 * Create new AI services instance.
 * Prefer using getAIServices() for the singleton instance.
 * Use this only when you need a fresh instance with different config.
 */
export function createAIServices(): AIServices {
  // Chat/Extraction - Kimi K2.5 via nahcrof or canopywave
  const chatBaseURL = process.env.CHAT_BASE_URL || 'https://ai.nahcrof.com/v1';
  const chatApiKey = process.env.CHAT_API_KEY || process.env.NAHCROF_API_KEY || '';
  const chatModel = process.env.CHAT_MODEL || 'kimi-k2.5';
  const chatJsonMode = process.env.CHAT_JSON_MODE === 'true';

  const chat = createChatClient({
    baseURL: chatBaseURL,
    apiKey: chatApiKey,
    model: chatModel,
    jsonMode: chatJsonMode,
  });

  // Extraction can use same or different endpoint
  // Reuse chat client when configs are identical to avoid duplicate HTTP clients
  const extractionBaseURL = process.env.EXTRACTION_BASE_URL || chatBaseURL;
  const extractionApiKey = process.env.EXTRACTION_API_KEY || chatApiKey;
  const extractionModel = process.env.EXTRACTION_MODEL || chatModel;
  // JSON mode for extraction - can be enabled separately from chat
  // Useful when provider supports JSON mode (e.g., Kimi, OpenAI)
  const extractionJsonMode = process.env.EXTRACTION_JSON_MODE === 'true';

  const extraction = (extractionBaseURL === chatBaseURL && 
                      extractionApiKey === chatApiKey && 
                      extractionModel === chatModel &&
                      extractionJsonMode === chatJsonMode)
    ? chat
    : createChatClient({
        baseURL: extractionBaseURL,
        apiKey: extractionApiKey,
        model: extractionModel,
        jsonMode: extractionJsonMode,
      });

  // Embeddings - Qwen3-Embedding-8B via Nebius
  const embeddingBaseURL = process.env.EMBEDDING_BASE_URL || 'https://api.tokenfactory.nebius.com/v1';
  const embeddingApiKey = process.env.EMBEDDING_API_KEY || '';
  const embeddingModel = process.env.EMBEDDING_MODEL || 'Qwen/Qwen3-Embedding-8B';
  const embeddingDims = parseInt(process.env.EMBEDDING_DIMS || '4096');

  const embedding = createEmbeddingClient({
    baseURL: embeddingBaseURL,
    apiKey: embeddingApiKey,
    model: embeddingModel,
    dimensions: embeddingDims,
  });

  // Reranker - Qwen3-Reranker-8B via Novita
  const rerankBaseURL = process.env.RERANK_BASE_URL || 'https://api.novita.ai/openai/v1';
  const rerankApiKey = process.env.RERANK_API_KEY || process.env.RERANKER_API_KEY || '';
  const rerankModel = process.env.RERANK_MODEL || 'qwen/qwen3-reranker-8b';

  const reranker = createRerankerClient({
    baseURL: rerankBaseURL,
    apiKey: rerankApiKey,
    model: rerankModel,
  });

  return { chat, extraction, embedding, reranker };
}

export { createChatClient, type ChatClient } from './clients/chat-client';
export { createEmbeddingClient, type EmbeddingClient } from './clients/embedding-client';
export { createRerankerClient, type RerankerClient } from './clients/reranker-client';
