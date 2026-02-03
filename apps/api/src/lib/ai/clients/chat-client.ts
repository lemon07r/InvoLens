import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateText } from 'ai';

export interface ChatClientConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  headers?: Record<string, string>;
  /**
   * Enable JSON mode for providers that support it (e.g., OpenAI, Kimi).
   * When enabled, the model will be instructed to return valid JSON.
   * Note: Not all providers support this feature.
   */
  jsonMode?: boolean;
}

export function createChatClient(config: ChatClientConfig) {
  const provider = createOpenAICompatible({
    name: 'chat-provider',
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    headers: config.headers,
  });

  const model = provider.chatModel(config.model);
  const jsonMode = config.jsonMode ?? false;

  return {
    async chat(messages: { role: 'user' | 'assistant' | 'system'; content: string }[], options?: { jsonMode?: boolean }) {
      const useJsonMode = options?.jsonMode ?? jsonMode;
      return generateText({ 
        model, 
        messages,
        ...(useJsonMode && { experimental_output: { type: 'json' } as any }),
      });
    },

    async generateText(prompt: string, systemPrompt?: string, options?: { jsonMode?: boolean }) {
      const messages: { role: 'user' | 'assistant' | 'system'; content: string }[] = [];
      if (systemPrompt) {
        messages.push({ role: 'system', content: systemPrompt });
      }
      messages.push({ role: 'user', content: prompt });
      const useJsonMode = options?.jsonMode ?? jsonMode;
      return generateText({ 
        model, 
        messages,
        ...(useJsonMode && { experimental_output: { type: 'json' } as any }),
      });
    },
  };
}

export type ChatClient = ReturnType<typeof createChatClient>;
