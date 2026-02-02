interface RerankerClientConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

interface RerankResult {
  index: number;
  relevanceScore: number;
  document: string;
}

export function createRerankerClient(config: RerankerClientConfig) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${config.apiKey}`,
    ...config.headers,
  };

  const timeoutMs = config.timeoutMs ?? 10000; // 10s default timeout

  return {
    async rerank(
      query: string,
      documents: string[],
      topK?: number
    ): Promise<RerankResult[]> {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(`${config.baseURL}/rerank`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: config.model,
            query,
            documents,
            top_n: topK ?? documents.length,
            return_documents: true,
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const error = await response.text();
          console.error(`Rerank failed: ${response.status} - ${error}`);
          throw new Error(`Reranking service unavailable (status: ${response.status})`);
        }

        const data = await response.json();
        return data.results.map((r: { index: number; relevance_score?: number; score?: number; document?: string }) => ({
          index: r.index,
          relevanceScore: r.relevance_score ?? r.score ?? 0,
          document: r.document ?? documents[r.index],
        }));
      } catch (error) {
        clearTimeout(timeoutId);
        if (error instanceof Error && error.name === 'AbortError') {
          throw new Error(`Reranking timed out after ${timeoutMs}ms`);
        }
        throw error;
      }
    },

    getModel(): string {
      return config.model;
    },
  };
}

export type RerankerClient = ReturnType<typeof createRerankerClient>;
