import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { secureHeaders } from 'hono/secure-headers';
import { requestId } from 'hono/request-id';

import auth from './routes/auth';
import upload from './routes/upload';
import invoices from './routes/invoices';
import chat from './routes/chat';
import exportRoute from './routes/export';
import health from './routes/health';
import { requireAuth } from './middleware/auth';

const app = new Hono();

// Middleware
app.use('*', requestId());
app.use('*', logger());
app.use('*', secureHeaders());
app.use('*', cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['X-Request-Id'],
  maxAge: 86400,
  credentials: true,
}));

// Error handling
app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return c.json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: process.env.NODE_ENV === 'production' 
        ? 'An unexpected error occurred' 
        : err.message,
    },
  }, 500);
});

// Not found handler
app.notFound((c) => {
  return c.json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'Endpoint not found' },
  }, 404);
});

// Public routes (no auth required)
app.route('/api/auth', auth);
app.route('/api/health', health);

// Protected routes (auth required)
app.use('/api/upload/*', requireAuth);
app.use('/api/invoices/*', requireAuth);
app.use('/api/chat/*', requireAuth);
app.use('/api/export/*', requireAuth);

app.route('/api/upload', upload);
app.route('/api/invoices', invoices);
app.route('/api/chat', chat);
app.route('/api/export', exportRoute);

// Root endpoint
app.get('/', (c) => {
  return c.json({
    name: 'InvoLens API',
    version: '0.0.1',
    docs: '/api/health',
  });
});

// Start server
const port = parseInt(process.env.PORT || '3000');

console.log(`🚀 InvoLens API starting on port ${port}`);

export default {
  port,
  fetch: app.fetch,
};
