import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { chatWithInvoices, saveChatMessage, getChatHistory, clearChatHistory } from '../services/rag.service';
import { DEFAULT_WORKSPACE_ID } from '../lib/constants';

const chat = new Hono();

// Chat message schema
const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })).optional().default([]),
  invoiceId: z.string().uuid().optional(), // Optional: filter to specific invoice
});

// POST /api/chat - Send chat message
chat.post('/', zValidator('json', chatSchema), async (c) => {
  try {
    const { message, history, invoiceId } = c.req.valid('json');
    
    // Only save to global history if not invoice-specific chat
    if (!invoiceId) {
      await saveChatMessage(
        DEFAULT_WORKSPACE_ID,
        'user',
        message
      );
    }
    
    // Get AI response with RAG (optionally filtered to specific invoice)
    const result = await chatWithInvoices(message, history, DEFAULT_WORKSPACE_ID, invoiceId);
    
    // Only save to global history if not invoice-specific chat
    if (!invoiceId) {
      await saveChatMessage(
        DEFAULT_WORKSPACE_ID,
        'assistant',
        result.response,
        result.sources
      );
    }
    
    return c.json({
      success: true,
      data: {
        response: result.response,
        sources: result.sources.map(s => ({
          invoiceId: s.invoiceId,
          invoiceNumber: s.invoiceNumber,
          supplierName: s.supplierName,
          page: s.page,
          relevanceScore: s.relevanceScore,
          excerpt: s.text.substring(0, 200) + (s.text.length > 200 ? '...' : ''),
        })),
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
    const limit = parseInt(c.req.query('limit') || '50');
    const history = await getChatHistory(undefined, limit);
    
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
    await clearChatHistory();
    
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
