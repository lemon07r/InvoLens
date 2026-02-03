import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import {
  chatWithInvoices,
  saveChatMessage,
  getChatHistory,
  clearChatHistory,
  createChatSession,
  getChatSessions,
  getChatSession,
  updateChatSession,
  deleteChatSession,
  generateSessionTitle,
  type ChatOptions,
} from '../services/rag.service';
import type { ChatMode } from '../lib/ai/prompts';

const chat = new Hono();

// ============================================
// Session Management Endpoints
// ============================================

// GET /api/chat/sessions - List all chat sessions
chat.get('/sessions', async (c) => {
  try {
    const user = c.get('user');
    const limit = parseInt(c.req.query('limit') || '50');
    const sessions = await getChatSessions(user.workspaceId, limit);

    return c.json({
      success: true,
      data: { sessions },
    });
  } catch (error) {
    console.error('Get chat sessions error:', error);
    return c.json({
      success: false,
      error: { code: 'SESSIONS_ERROR', message: 'Failed to get chat sessions' },
    }, 500);
  }
});

// POST /api/chat/sessions - Create a new chat session
chat.post('/sessions', zValidator('json', z.object({
  title: z.string().max(255).optional(),
}).optional()), async (c) => {
  try {
    const user = c.get('user');
    const body = c.req.valid('json');
    const session = await createChatSession(user.workspaceId, body?.title);

    return c.json({
      success: true,
      data: { session },
    });
  } catch (error) {
    console.error('Create chat session error:', error);
    return c.json({
      success: false,
      error: { code: 'CREATE_SESSION_ERROR', message: 'Failed to create chat session' },
    }, 500);
  }
});

// GET /api/chat/sessions/:sessionId - Get a specific session with its messages
chat.get('/sessions/:sessionId', async (c) => {
  try {
    const user = c.get('user');
    const sessionId = c.req.param('sessionId');
    const limit = parseInt(c.req.query('limit') || '100');

    const session = await getChatSession(sessionId, user.workspaceId);
    if (!session) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Chat session not found' },
      }, 404);
    }

    const messages = await getChatHistory(user.workspaceId, limit, sessionId);

    return c.json({
      success: true,
      data: {
        session,
        messages: messages.reverse(), // Return in chronological order
      },
    });
  } catch (error) {
    console.error('Get chat session error:', error);
    return c.json({
      success: false,
      error: { code: 'SESSION_ERROR', message: 'Failed to get chat session' },
    }, 500);
  }
});

// PATCH /api/chat/sessions/:sessionId - Update session (e.g., rename)
chat.patch('/sessions/:sessionId', zValidator('json', z.object({
  title: z.string().max(255).optional(),
})), async (c) => {
  try {
    const user = c.get('user');
    const sessionId = c.req.param('sessionId');
    const { title } = c.req.valid('json');

    const session = await updateChatSession(sessionId, user.workspaceId, { title });
    if (!session) {
      return c.json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Chat session not found' },
      }, 404);
    }

    return c.json({
      success: true,
      data: { session },
    });
  } catch (error) {
    console.error('Update chat session error:', error);
    return c.json({
      success: false,
      error: { code: 'UPDATE_SESSION_ERROR', message: 'Failed to update chat session' },
    }, 500);
  }
});

// DELETE /api/chat/sessions/:sessionId - Delete a session and its messages
chat.delete('/sessions/:sessionId', async (c) => {
  try {
    const user = c.get('user');
    const sessionId = c.req.param('sessionId');

    await deleteChatSession(sessionId, user.workspaceId);

    return c.json({
      success: true,
      data: { message: 'Chat session deleted' },
    });
  } catch (error) {
    console.error('Delete chat session error:', error);
    return c.json({
      success: false,
      error: { code: 'DELETE_SESSION_ERROR', message: 'Failed to delete chat session' },
    }, 500);
  }
});

// ============================================
// Chat Message Endpoints
// ============================================

// Chat message schema
const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })).optional().default([]),
  invoiceId: z.string().uuid().optional(), // Optional: filter to specific invoice
  sessionId: z.string().uuid().optional(), // Optional: associate with a session
  mode: z.enum(['general', 'citation-only']).optional().default('general'), // Chat mode
  useTools: z.boolean().optional().default(true), // Whether to enable AI tools
});

// POST /api/chat - Send chat message
chat.post('/', zValidator('json', chatSchema), async (c) => {
  try {
    const user = c.get('user');
    const { message, history, invoiceId, sessionId, mode, useTools } = c.req.valid('json');

    let activeSessionId = sessionId;

    // If sessionId provided, verify it exists and belongs to user
    if (sessionId) {
      const session = await getChatSession(sessionId, user.workspaceId);
      if (!session) {
        return c.json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Chat session not found' },
        }, 404);
      }
    }

    // For non-invoice-specific chat, auto-create session if not provided
    if (!invoiceId && !activeSessionId) {
      const title = await generateSessionTitle(message);
      const newSession = await createChatSession(user.workspaceId, title);
      activeSessionId = newSession.id;
    }

    // Save user message (only for session-based chat, not invoice-specific)
    if (!invoiceId && activeSessionId) {
      await saveChatMessage(
        user.workspaceId,
        'user',
        message,
        undefined,
        activeSessionId
      );
    }

    // Build chat options
    const chatOptions: ChatOptions = {
      mode: mode as ChatMode,
      useTools,
    };

    // Get AI response with RAG (optionally filtered to specific invoice)
    const result = await chatWithInvoices(message, history, user.workspaceId, invoiceId, chatOptions);

    // Save assistant message (only for session-based chat, not invoice-specific)
    if (!invoiceId && activeSessionId) {
      await saveChatMessage(
        user.workspaceId,
        'assistant',
        result.response,
        result.sources,
        activeSessionId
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
        sessionId: activeSessionId, // Return the session ID (new or existing)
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

// GET /api/chat/history - Get chat history (legacy, returns all messages or session-specific)
chat.get('/history', async (c) => {
  try {
    const user = c.get('user');
    const limit = parseInt(c.req.query('limit') || '50');
    const sessionId = c.req.query('sessionId');

    const history = await getChatHistory(user.workspaceId, limit, sessionId);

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

// DELETE /api/chat/history - Clear chat history (legacy, clears all or session-specific)
chat.delete('/history', async (c) => {
  try {
    const user = c.get('user');
    const sessionId = c.req.query('sessionId');

    await clearChatHistory(user.workspaceId, sessionId);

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
