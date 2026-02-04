import type { MiddlewareHandler } from 'hono';

const XSS_PATTERNS = [
  /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
  /javascript:/gi,
  /on\w+\s*=/gi,
  /<iframe/gi,
  /<object/gi,
  /<embed/gi,
  /<link/gi,
  /data:text\/html/gi,
  /vbscript:/gi,
];

const SQL_INJECTION_PATTERNS = [
  /(\b)(union)(\s+)(select)(\b)/gi,
  /(\b)(select)(\s+)(\*|\w+)(\s+)(from)(\b)/gi,
  /(\b)(insert)(\s+)(into)(\b)/gi,
  /(\b)(delete)(\s+)(from)(\b)/gi,
  /(\b)(drop)(\s+)(table|database)(\b)/gi,
  /(\b)(update)(\s+)(\w+)(\s+)(set)(\b)/gi,
  /--\s*$/gm,
  /;\s*--/g,
  /'\s*or\s*'1'\s*=\s*'1/gi,
  /'\s*or\s*1\s*=\s*1/gi,
  /"\s*or\s*"1"\s*=\s*"1/gi,
  /"\s*or\s*1\s*=\s*1/gi,
  /(\b)(exec|execute)(\s*\()/gi,
  /(\b)(xp_)/gi,
];

const PATH_TRAVERSAL_PATTERNS = [
  /\.\.\//g,
  /\.\.%2f/gi,
  /\.\.%5c/gi,
  /\.\.\\/g,
  /%2e%2e%2f/gi,
  /%2e%2e\//gi,
  /\.%2e\//gi,
  /%2e\.\//gi,
];

export interface SanitizeResult {
  isClean: boolean;
  threats: string[];
  sanitized: string;
}

export function sanitizeString(input: string): SanitizeResult {
  const threats: string[] = [];
  let sanitized = input;

  for (const pattern of XSS_PATTERNS) {
    if (pattern.test(input)) {
      threats.push('XSS attempt detected');
      sanitized = sanitized.replace(pattern, '');
    }
    pattern.lastIndex = 0;
  }

  for (const pattern of SQL_INJECTION_PATTERNS) {
    if (pattern.test(input)) {
      threats.push('SQL injection attempt detected');
    }
    pattern.lastIndex = 0;
  }

  for (const pattern of PATH_TRAVERSAL_PATTERNS) {
    if (pattern.test(input)) {
      threats.push('Path traversal attempt detected');
      sanitized = sanitized.replace(pattern, '');
    }
    pattern.lastIndex = 0;
  }

  sanitized = sanitized
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');

  return {
    isClean: threats.length === 0,
    threats,
    sanitized,
  };
}

export function sanitizeObject(obj: unknown): { isClean: boolean; threats: string[] } {
  const threats: string[] = [];

  function traverse(value: unknown): void {
    if (typeof value === 'string') {
      const result = sanitizeString(value);
      threats.push(...result.threats);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        traverse(item);
      }
    } else if (value !== null && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        const keyResult = sanitizeString(key);
        threats.push(...keyResult.threats);
        traverse((value as Record<string, unknown>)[key]);
      }
    }
  }

  traverse(obj);

  return {
    isClean: threats.length === 0,
    threats: [...new Set(threats)],
  };
}

export function inputSanitizer(options?: {
  logThreats?: boolean;
  blockOnThreat?: boolean;
  skipPaths?: string[];
}): MiddlewareHandler {
  const {
    logThreats = true,
    blockOnThreat = false,
    skipPaths = ['/api/health'],
  } = options || {};

  return async (c, next) => {
    const path = c.req.path;

    for (const skipPath of skipPaths) {
      if (path.startsWith(skipPath)) {
        await next();
        return;
      }
    }

    const threats: string[] = [];

    const queryParams = Object.fromEntries(new URL(c.req.url).searchParams);
    const queryResult = sanitizeObject(queryParams);
    threats.push(...queryResult.threats);

    if (['POST', 'PUT', 'PATCH'].includes(c.req.method)) {
      const contentType = c.req.header('content-type') || '';
      
      if (contentType.includes('application/json')) {
        try {
          const body = await c.req.json();
          const bodyResult = sanitizeObject(body);
          threats.push(...bodyResult.threats);
        } catch {
          // Ignore JSON parsing errors here, let the route handler deal with it
        }
      }
    }

    if (threats.length > 0) {
      const uniqueThreats = [...new Set(threats)];
      
      if (logThreats) {
        console.warn(`[Security] Threats detected in request to ${path}:`, uniqueThreats);
      }

      c.set('securityThreats', uniqueThreats);

      if (blockOnThreat) {
        return c.json(
          {
            success: false,
            error: {
              code: 'SECURITY_THREAT_DETECTED',
              message: 'Request contains potentially malicious content',
            },
          },
          400
        );
      }
    }

    await next();
  };
}

export function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function sanitizeFilename(filename: string): string {
  let safe = filename.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
  
  safe = safe.replace(/\.\./g, '_');
  
  safe = safe.replace(/^\.+/, '');
  
  if (safe.length > 255) {
    const ext = safe.slice(safe.lastIndexOf('.'));
    safe = safe.slice(0, 255 - ext.length) + ext;
  }

  return safe || 'unnamed';
}