import { Hono } from 'hono';
import { db } from '../db';
import { sql } from 'kysely';

const health = new Hono();

// GET /api/health - Basic health check
health.get('/', async (c) => {
  const checks: Record<string, { status: 'ok' | 'error'; latency?: number; error?: string }> = {};
  
  // Check database
  const dbStart = Date.now();
  try {
    await sql`SELECT 1`.execute(db);
    checks.database = { status: 'ok', latency: Date.now() - dbStart };
  } catch (error) {
    checks.database = { 
      status: 'error', 
      latency: Date.now() - dbStart,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
  
  // Check pgvector extension
  try {
    await sql`SELECT 1 FROM pg_extension WHERE extname = 'vector'`.execute(db);
    checks.pgvector = { status: 'ok' };
  } catch {
    checks.pgvector = { status: 'error', error: 'pgvector extension not found' };
  }
  
  const allHealthy = Object.values(checks).every(c => c.status === 'ok');
  
  return c.json({
    success: true,
    data: {
      status: allHealthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      checks,
    },
  }, allHealthy ? 200 : 503);
});

// GET /api/health/ready - Readiness probe for k8s
health.get('/ready', async (c) => {
  try {
    await sql`SELECT 1`.execute(db);
    return c.json({ ready: true }, 200);
  } catch {
    return c.json({ ready: false }, 503);
  }
});

// GET /api/health/live - Liveness probe for k8s
health.get('/live', (c) => {
  return c.json({ alive: true }, 200);
});

export default health;
