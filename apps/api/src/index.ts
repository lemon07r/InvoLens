import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { requestId } from 'hono/request-id';

import auth from './routes/auth';
import upload from './routes/upload';
import invoices from './routes/invoices';
import chat from './routes/chat';
import exportRoute from './routes/export';
import health from './routes/health';
import docs from './routes/docs';
import { requireAuth } from './middleware/auth';
import { globalRateLimit, authRateLimit, aiRateLimit, uploadRateLimit } from './middleware/rate-limit';
import { csrfTokenMiddleware, validateOrigin } from './middleware/csrf';
import { enhancedSecurityHeaders } from './middleware/security-headers';
import { inputSanitizer } from './middleware/sanitize';
import { requestLogger, logSlowRequests } from './middleware/logging';
import { logger } from './lib/logger';

const app = new Hono();

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  ...(process.env.ALLOWED_ORIGINS?.split(',') || []),
];

// Core middleware
app.use('*', requestId());
app.use('*', requestLogger());
app.use('*', logSlowRequests(2000));
app.use('*', secureHeaders());
app.use('*', enhancedSecurityHeaders());
app.use('*', globalRateLimit);
app.use('*', inputSanitizer({ logThreats: true, blockOnThreat: false }));

// CORS configuration
app.use('*', cors({
  origin: allowedOrigins,
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-XSRF-TOKEN'],
  exposeHeaders: ['X-Request-Id', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  maxAge: 86400,
  credentials: true,
}));

// Origin validation for state-changing requests
app.use('*', validateOrigin(allowedOrigins));

// CSRF token generation
app.use('*', csrfTokenMiddleware());

// Error handling
app.onError((err, c) => {
  const requestId = c.get('requestId');
  logger.error('Unhandled error', err, {
    requestId,
    method: c.req.method,
    path: c.req.path,
  });
  
  return c.json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: process.env.NODE_ENV === 'production' 
        ? 'An unexpected error occurred' 
        : err.message,
      requestId,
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
app.use('/api/auth/*', authRateLimit);
app.route('/api/auth', auth);
app.route('/api/health', health);
app.route('/api/docs', docs);

// Protected routes (auth required)
app.use('/api/upload/*', requireAuth);
app.use('/api/upload/*', uploadRateLimit);
app.use('/api/invoices/*', requireAuth);
app.use('/api/chat/*', requireAuth);
app.use('/api/chat/*', aiRateLimit);
app.use('/api/export/*', requireAuth);

// AI endpoints get additional rate limiting
app.use('/api/invoices/*/ai-edit', aiRateLimit);
app.use('/api/invoices/*/reprocess', aiRateLimit);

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
