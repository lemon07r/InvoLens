import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import {
  createUser,
  verifyCredentials,
  createSession,
  validateSession,
  invalidateSession,
} from '../services/auth.service';

const auth = new Hono();

const SESSION_COOKIE_NAME = 'involens_session';
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60; // 7 days in seconds

// Register schema
const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().max(100).optional(),
});

// Login schema
const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

// POST /api/auth/register - Register a new user
auth.post('/register', zValidator('json', registerSchema), async (c) => {
  try {
    const { email, password, name } = c.req.valid('json');

    const user = await createUser(email, password, name);
    const token = await createSession(user.id);

    // Set session cookie
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'Lax',
      maxAge: COOKIE_MAX_AGE,
      path: '/',
    });

    return c.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Registration failed';
    
    if (message.includes('already exists')) {
      return c.json({
        success: false,
        error: { code: 'USER_EXISTS', message },
      }, 409);
    }

    console.error('Registration error:', error);
    return c.json({
      success: false,
      error: { code: 'REGISTRATION_ERROR', message: 'Registration failed' },
    }, 500);
  }
});

// POST /api/auth/login - Login user
auth.post('/login', zValidator('json', loginSchema), async (c) => {
  try {
    const { email, password } = c.req.valid('json');

    const user = await verifyCredentials(email, password);
    if (!user) {
      return c.json({
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
      }, 401);
    }

    const token = await createSession(user.id);

    // Set session cookie
    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'Lax',
      maxAge: COOKIE_MAX_AGE,
      path: '/',
    });

    return c.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return c.json({
      success: false,
      error: { code: 'LOGIN_ERROR', message: 'Login failed' },
    }, 500);
  }
});

// POST /api/auth/logout - Logout user
auth.post('/logout', async (c) => {
  try {
    const token = getCookie(c, SESSION_COOKIE_NAME);
    
    if (token) {
      await invalidateSession(token);
    }

    // Clear session cookie
    deleteCookie(c, SESSION_COOKIE_NAME, {
      path: '/',
    });

    return c.json({
      success: true,
      data: { message: 'Logged out successfully' },
    });
  } catch (error) {
    console.error('Logout error:', error);
    return c.json({
      success: false,
      error: { code: 'LOGOUT_ERROR', message: 'Logout failed' },
    }, 500);
  }
});

// GET /api/auth/me - Get current user
auth.get('/me', async (c) => {
  try {
    const token = getCookie(c, SESSION_COOKIE_NAME);
    
    if (!token) {
      return c.json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
      }, 401);
    }

    const user = await validateSession(token);
    if (!user) {
      // Clear invalid session cookie
      deleteCookie(c, SESSION_COOKIE_NAME, {
        path: '/',
      });
      
      return c.json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Session expired or invalid' },
      }, 401);
    }

    return c.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
      },
    });
  } catch (error) {
    console.error('Get user error:', error);
    return c.json({
      success: false,
      error: { code: 'AUTH_ERROR', message: 'Failed to get user' },
    }, 500);
  }
});

export default auth;
