import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateText, generateObject } from 'ai';
import { z } from 'zod';

interface ChatClientConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  headers?: Record<string, string>;
}

export function createChatClient(config: ChatClientConfig) {
  const provider = createOpenAICompatible({
    name: 'chat-provider',
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    headers: config.headers,
  });

  const model = provider.chatModel(config.model);

  return {
    async chat(messages: { role: 'user' | 'assistant' | 'system'; content: string }[]) {
      return generateText({ model, messages });
    },

    async extractStructured<T extends z.ZodType>(
      prompt: string,
      schema: T,
      systemPrompt?: string
    ): Promise<z.output<T>> {
      const result = await generateObject({
        model,
        schema,
        prompt,
        system: systemPrompt,
      });
      return result.object as z.output<T>;
    },

    async generateText(prompt: string, systemPrompt?: string) {
      const messages: { role: 'user' | 'assistant' | 'system'; content: string }[] = [];
      if (systemPrompt) {
        messages.push({ role: 'system', content: systemPrompt });
      }
      messages.push({ role: 'user', content: prompt });
      return generateText({ model, messages });
    },
  };
}

export type ChatClient = ReturnType<typeof createChatClient>;
