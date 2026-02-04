import type { MiddlewareHandler, Context } from 'hono';
import { logger, type ChildLogger } from '../lib/logger';

declare module 'hono' {
  interface ContextVariableMap {
    logger: ChildLogger;
    requestStart: number;
  }
}

function getClientIP(c: Context): string {
  const forwardedFor = c.req.header('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }
  return c.req.header('x-real-ip') || '127.0.0.1';
}

export function requestLogger(): MiddlewareHandler {
  return async (c, next) => {
    const start = Date.now();
    const requestId = c.get('requestId') || c.req.header('x-request-id') || crypto.randomUUID();
    const method = c.req.method;
    const path = c.req.path;
    const userAgent = c.req.header('user-agent') || 'unknown';
    const ip = getClientIP(c);

    const childLogger = logger.child({
      requestId,
      method,
      path,
    });

    c.set('logger', childLogger);
    c.set('requestStart', start);

    const user = c.get('user');
    const userId = user?.id;
    const workspaceId = user?.workspaceId;

    childLogger.info('Request started', {
      requestId,
      method,
      path,
      ip,
      userAgent: userAgent.substring(0, 100),
      ...(userId && { userId }),
      ...(workspaceId && { workspaceId }),
    });

    try {
      await next();
    } catch (err) {
      const duration = Date.now() - start;
      childLogger.error('Request failed with exception', err, {
        requestId,
        method,
        path,
        duration,
      } as Record<string, unknown>);
      throw err;
    }

    const duration = Date.now() - start;
    const status = c.res.status;

    const logData = {
      requestId,
      method,
      path,
      status,
      duration,
      ...(userId && { userId }),
      ...(workspaceId && { workspaceId }),
    };

    if (status >= 500) {
      childLogger.error('Request completed with server error', undefined, logData);
    } else if (status >= 400) {
      childLogger.warn('Request completed with client error', logData);
    } else {
      childLogger.info('Request completed', logData, { duration });
    }
  };
}

export function logSlowRequests(thresholdMs: number = 1000): MiddlewareHandler {
  return async (c, next) => {
    const start = Date.now();
    
    await next();
    
    const duration = Date.now() - start;
    if (duration > thresholdMs) {
      const requestId = c.get('requestId');
      logger.warn('Slow request detected', {
        requestId,
        method: c.req.method,
        path: c.req.path,
        duration,
        threshold: thresholdMs,
      } as Record<string, unknown>);
    }
  };
}

export function logDatabaseQueries(): {
  beforeQuery: (query: string) => number;
  afterQuery: (startTime: number, query: string, rows?: number) => void;
} {
  return {
    beforeQuery: (_query: string) => {
      return Date.now();
    },
    afterQuery: (startTime: number, query: string, rows?: number) => {
      const duration = Date.now() - startTime;
      const truncatedQuery = query.length > 200 ? query.substring(0, 200) + '...' : query;
      
      if (duration > 100) {
        logger.warn('Slow database query', {
          query: truncatedQuery,
          duration,
          rows,
        } as Record<string, unknown>);
      } else {
        logger.debug(`DB query completed in ${duration}ms`);
      }
    },
  };
}

export function createOperationLogger(
  operation: string,
  c?: Context
): {
  start: () => void;
  success: (data?: Record<string, unknown>) => void;
  failure: (err: unknown, data?: Record<string, unknown>) => void;
} {
  const startTime = Date.now();
  const requestId = c?.get('requestId');
  const log = c?.get('logger') || logger;

  return {
    start: () => {
      log.debug(`${operation} started`);
    },
    success: (data?: Record<string, unknown>) => {
      const duration = Date.now() - startTime;
      log.info(`${operation} completed`, {
        requestId,
        duration,
        ...data,
      } as Record<string, unknown>);
    },
    failure: (err: unknown, data?: Record<string, unknown>) => {
      const duration = Date.now() - startTime;
      log.error(`${operation} failed`, err, {
        requestId,
        duration,
        ...data,
      });
    },
  };
}