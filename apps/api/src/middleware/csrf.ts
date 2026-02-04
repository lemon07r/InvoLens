import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';

const CSRF_TOKEN_NAME = 'XSRF-TOKEN';
const CSRF_HEADER_NAME = 'X-XSRF-TOKEN';
const CSRF_TOKEN_LENGTH = 32;

function generateCSRFToken(): string {
  const bytes = new Uint8Array(CSRF_TOKEN_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const tokenStore = new Map<string, { token: string; createdAt: number }>();
const TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

setInterval(() => {
  const now = Date.now();
  for (const [key, value] of tokenStore.entries()) {
    if (now - value.createdAt > TOKEN_EXPIRY_MS) {
      tokenStore.delete(key);
    }
  }
}, 60 * 60 * 1000); // Clean up every hour

function getSessionId(c: Context): string | undefined {
  const sessionCookie = getCookie(c, 'session');
  if (sessionCookie) {
    return sessionCookie.substring(0, 16);
  }
  return undefined;
}

export function csrfTokenMiddleware(): MiddlewareHandler {
  return async (c, next) => {
    const sessionId = getSessionId(c);
    
    if (!sessionId) {
      await next();
      return;
    }

    let storedData = tokenStore.get(sessionId);
    
    if (!storedData || Date.now() - storedData.createdAt > TOKEN_EXPIRY_MS) {
      const token = generateCSRFToken();
      storedData = { token, createdAt: Date.now() };
      tokenStore.set(sessionId, storedData);
    }

    setCookie(c, CSRF_TOKEN_NAME, storedData.token, {
      path: '/',
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'Lax',
      maxAge: TOKEN_EXPIRY_MS / 1000,
    });

    await next();
  };
}

export function csrfProtection(options?: {
  skipMethods?: string[];
  skipPaths?: string[];
}): MiddlewareHandler {
  const skipMethods = options?.skipMethods || ['GET', 'HEAD', 'OPTIONS'];
  const skipPaths = options?.skipPaths || [];

  return async (c, next) => {
    const method = c.req.method.toUpperCase();
    const path = c.req.path;

    if (skipMethods.includes(method)) {
      await next();
      return;
    }

    for (const skipPath of skipPaths) {
      if (path.startsWith(skipPath)) {
        await next();
        return;
      }
    }

    const sessionId = getSessionId(c);
    if (!sessionId) {
      await next();
      return;
    }

    const storedData = tokenStore.get(sessionId);
    if (!storedData) {
      return c.json(
        {
          success: false,
          error: {
            code: 'CSRF_TOKEN_MISSING',
            message: 'CSRF token not found. Please refresh the page and try again.',
          },
        },
        403
      );
    }

    const headerToken = c.req.header(CSRF_HEADER_NAME);

    if (!headerToken) {
      return c.json(
        {
          success: false,
          error: {
            code: 'CSRF_TOKEN_REQUIRED',
            message: 'CSRF token header is required for this request.',
          },
        },
        403
      );
    }

    if (headerToken !== storedData.token) {
      return c.json(
        {
          success: false,
          error: {
            code: 'CSRF_TOKEN_INVALID',
            message: 'Invalid CSRF token. Please refresh the page and try again.',
          },
        },
        403
      );
    }

    await next();
  };
}

export function validateOrigin(allowedOrigins: string[]): MiddlewareHandler {
  return async (c, next) => {
    const method = c.req.method.toUpperCase();
    
    if (['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      await next();
      return;
    }

    const origin = c.req.header('origin');
    const referer = c.req.header('referer');

    if (!origin && !referer) {
      await next();
      return;
    }

    const requestOrigin = origin || (referer ? new URL(referer).origin : null);

    if (!requestOrigin) {
      await next();
      return;
    }

    const isAllowed = allowedOrigins.some((allowed) => {
      if (allowed === '*') return true;
      return requestOrigin === allowed || requestOrigin.endsWith(allowed);
    });

    if (!isAllowed) {
      console.warn(`[CSRF] Origin validation failed: ${requestOrigin} not in allowed origins`);
      return c.json(
        {
          success: false,
          error: {
            code: 'ORIGIN_NOT_ALLOWED',
            message: 'Request origin is not allowed.',
          },
        },
        403
      );
    }

    await next();
  };
}

export function clearCSRFTokenStore(): void {
  tokenStore.clear();
}

export function getCSRFStats(): { tokens: number } {
  return { tokens: tokenStore.size };
}