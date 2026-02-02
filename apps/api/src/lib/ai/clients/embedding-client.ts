import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { embedMany, embed } from 'ai';

interface EmbeddingClientConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  dimensions?: number;
  headers?: Record<string, string>;
}

export function createEmbeddingClient(config: EmbeddingClientConfig) {
  const provider = createOpenAICompatible({
    name: 'embedding-provider',
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    headers: config.headers,
  });

  const model = provider.textEmbeddingModel(config.model);

  const targetDims = config.dimensions || 4096;

  // Truncate embedding to target dimensions (for pgvector compatibility)
  const truncate = (embedding: number[]): number[] => {
    if (embedding.length <= targetDims) return embedding;
    return embedding.slice(0, targetDims);
  };

  return {
    async embedText(text: string): Promise<number[]> {
      const result = await embed({ model, value: text });
      return truncate(result.embedding);
    },

    async embedMany(texts: string[]): Promise<number[][]> {
      const result = await embedMany({ model, values: texts });
      return result.embeddings.map(truncate);
    },

    getDimensions(): number {
      return targetDims;
    },

    getModel(): string {
      return config.model;
    },
  };
}

export type EmbeddingClient = ReturnType<typeof createEmbeddingClient>;
