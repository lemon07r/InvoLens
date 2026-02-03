import { createMiddleware } from 'hono/factory';
import { getCookie } from 'hono/cookie';
import { validateSession, type AuthUser } from '../services/auth.service';

const SESSION_COOKIE_NAME = 'involens_session';

// Extend Hono's context to include user
declare module 'hono' {
  interface ContextVariableMap {
    user: AuthUser;
  }
}

/**
 * Middleware that requires authentication.
 * Returns 401 if user is not authenticated.
 */
export const requireAuth = createMiddleware(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);

  if (!token) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    }, 401);
  }

  const user = await validateSession(token);
  if (!user) {
    return c.json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Session expired or invalid' },
    }, 401);
  }

  // Set user in context for use in route handlers
  c.set('user', user);

  await next();
});

/**
 * Middleware that optionally loads user if authenticated.
 * Does not return 401 if user is not authenticated.
 */
export const optionalAuth = createMiddleware(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);

  if (token) {
    const user = await validateSession(token);
    if (user) {
      c.set('user', user);
    }
  }

  await next();
});
