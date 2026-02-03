import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { chatWithInvoices, saveChatMessage, getChatHistory, clearChatHistory, type ChatOptions } from '../services/rag.service';
import type { ChatMode } from '../lib/ai/prompts';

const chat = new Hono();

// Chat message schema
const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })).optional().default([]),
  invoiceId: z.string().uuid().optional(), // Optional: filter to specific invoice
  mode: z.enum(['general', 'citation-only']).optional().default('general'), // Chat mode
  useTools: z.boolean().optional().default(true), // Whether to enable AI tools
});

// POST /api/chat - Send chat message
chat.post('/', zValidator('json', chatSchema), async (c) => {
  try {
    const user = c.get('user');
    const { message, history, invoiceId, mode, useTools } = c.req.valid('json');
    
    // Only save to global history if not invoice-specific chat
    if (!invoiceId) {
      await saveChatMessage(
        user.workspaceId,
        'user',
        message
      );
    }
    
    // Build chat options
    const chatOptions: ChatOptions = {
      mode: mode as ChatMode,
      useTools,
    };
    
    // Get AI response with RAG (optionally filtered to specific invoice)
    const result = await chatWithInvoices(message, history, user.workspaceId, invoiceId, chatOptions);
    
    // Only save to global history if not invoice-specific chat
    if (!invoiceId) {
      await saveChatMessage(
        user.workspaceId,
        'assistant',
        result.response,
        result.sources
      );
    }
    
    // Build source index map for frontend citation linking
    const sourceIndexMap: Record<number, { invoiceId: string; invoiceNumber?: string }> = {};
    result.sources.forEach((s, i) => {
      sourceIndexMap[i + 1] = {
        invoiceId: s.invoiceId,
        invoiceNumber: s.invoiceNumber,
      };
    });
    
    return c.json({
      success: true,
      data: {
        response: result.response,
        sources: result.sources.map((s, index) => ({
          sourceIndex: index + 1, // 1-based index for [Source N] references
          invoiceId: s.invoiceId,
          invoiceNumber: s.invoiceNumber,
          supplierName: s.supplierName,
          page: s.page,
          chunkType: s.chunkType,
          relevanceScore: s.relevanceScore,
          excerpt: s.text.substring(0, 200) + (s.text.length > 200 ? '...' : ''),
        })),
        sourceIndexMap, // Map of source index to invoice info for citation linking
        toolsUsed: result.toolsUsed,
        mode,
      },
    });
  } catch (error) {
    console.error('Chat error:', error);
    return c.json({
      success: false,
      error: { code: 'CHAT_ERROR', message: 'Failed to process chat message' },
    }, 500);
  }
});

// GET /api/chat/history - Get chat history
chat.get('/history', async (c) => {
  try {
    const user = c.get('user');
    const limit = parseInt(c.req.query('limit') || '50');
    const history = await getChatHistory(user.workspaceId, limit);
    
    return c.json({
      success: true,
      data: {
        messages: history.reverse(), // Return in chronological order
      },
    });
  } catch (error) {
    console.error('Get chat history error:', error);
    return c.json({
      success: false,
      error: { code: 'HISTORY_ERROR', message: 'Failed to get chat history' },
    }, 500);
  }
});

// DELETE /api/chat/history - Clear chat history
chat.delete('/history', async (c) => {
  try {
    const user = c.get('user');
    await clearChatHistory(user.workspaceId);
    
    return c.json({
      success: true,
      data: { message: 'Chat history cleared' },
    });
  } catch (error) {
    console.error('Clear chat history error:', error);
    return c.json({
      success: false,
      error: { code: 'CLEAR_ERROR', message: 'Failed to clear chat history' },
    }, 500);
  }
});

export default chat;
