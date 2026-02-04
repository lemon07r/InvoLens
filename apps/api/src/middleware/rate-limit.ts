import type { Context, MiddlewareHandler } from 'hono';

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyGenerator?: (c: Context) => string;
}

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore.entries()) {
    if (entry.resetTime < now) {
      rateLimitStore.delete(key);
    }
  }
}, 60000);

if (typeof process !== 'undefined') {
  process.on('beforeExit', () => {
    clearInterval(cleanupInterval);
  });
}

function getClientIP(c: Context): string {
  const forwardedFor = c.req.header('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }
  
  const realIP = c.req.header('x-real-ip');
  if (realIP) {
    return realIP;
  }

  return '127.0.0.1';
}

export function rateLimiter(config: RateLimitConfig): MiddlewareHandler {
  const {
    windowMs,
    maxRequests,
    message = 'Too many requests, please try again later',
    keyGenerator = (c: Context) => getClientIP(c),
  } = config;

  return async (c, next) => {
    const key = keyGenerator(c);
    const now = Date.now();

    let entry = rateLimitStore.get(key);

    if (!entry || entry.resetTime < now) {
      entry = {
        count: 1,
        resetTime: now + windowMs,
      };
      rateLimitStore.set(key, entry);
    } else {
      entry.count++;
    }

    const remaining = Math.max(0, maxRequests - entry.count);
    const resetIn = Math.ceil((entry.resetTime - now) / 1000);

    c.header('X-RateLimit-Limit', maxRequests.toString());
    c.header('X-RateLimit-Remaining', remaining.toString());
    c.header('X-RateLimit-Reset', resetIn.toString());

    if (entry.count > maxRequests) {
      c.header('Retry-After', resetIn.toString());
      return c.json(
        {
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message,
            retryAfter: resetIn,
          },
        },
        429
      );
    }

    await next();
  };
}

export const globalRateLimit = rateLimiter({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 1000, // 1000 requests per minute
  message: 'Too many requests from this IP, please try again later',
});

export const aiRateLimit = rateLimiter({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 20, // 20 AI requests per minute
  message: 'AI request limit exceeded. Please wait before making more AI requests.',
  keyGenerator: (c) => {
    const user = c.get('user');
    const ip = getClientIP(c);
    return user ? `ai:user:${user.id}` : `ai:ip:${ip}`;
  },
});

export const authRateLimit = rateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 10, // 10 auth attempts per 15 minutes
  message: 'Too many authentication attempts. Please try again later.',
});

export const uploadRateLimit = rateLimiter({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 10, // 10 uploads per minute
  message: 'Upload limit exceeded. Please wait before uploading more files.',
  keyGenerator: (c) => {
    const user = c.get('user');
    const ip = getClientIP(c);
    return user ? `upload:user:${user.id}` : `upload:ip:${ip}`;
  },
});

export function clearRateLimitStore(): void {
  rateLimitStore.clear();
}

export function getRateLimitStats(): { entries: number; keys: string[] } {
  return {
    entries: rateLimitStore.size,
    keys: Array.from(rateLimitStore.keys()),
  };
}