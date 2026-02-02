import { createChatClient } from './clients/chat-client';
import { createEmbeddingClient } from './clients/embedding-client';
import { createRerankerClient } from './clients/reranker-client';

export function createAIServices() {
  // Chat/Extraction - Kimi K2.5 via nahcrof or canopywave
  const chatBaseURL = process.env.CHAT_BASE_URL || 'https://ai.nahcrof.com/v1';
  const chatApiKey = process.env.CHAT_API_KEY || process.env.NAHCROF_API_KEY || '';
  const chatModel = process.env.CHAT_MODEL || 'kimi-k2.5';

  const chat = createChatClient({
    baseURL: chatBaseURL,
    apiKey: chatApiKey,
    model: chatModel,
  });

  // Extraction can use same or different endpoint
  const extractionBaseURL = process.env.EXTRACTION_BASE_URL || chatBaseURL;
  const extractionApiKey = process.env.EXTRACTION_API_KEY || chatApiKey;
  const extractionModel = process.env.EXTRACTION_MODEL || chatModel;

  const extraction = createChatClient({
    baseURL: extractionBaseURL,
    apiKey: extractionApiKey,
    model: extractionModel,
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

export type AIServices = ReturnType<typeof createAIServices>;

export { createChatClient } from './clients/chat-client';
export { createEmbeddingClient } from './clients/embedding-client';
export { createRerankerClient } from './clients/reranker-client';
