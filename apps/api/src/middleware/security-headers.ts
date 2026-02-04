import type { MiddlewareHandler } from 'hono';

interface SecurityHeadersConfig {
  contentSecurityPolicy?: string | false;
  strictTransportSecurity?: string | false;
  xFrameOptions?: 'DENY' | 'SAMEORIGIN' | false;
  xContentTypeOptions?: 'nosniff' | false;
  referrerPolicy?: string | false;
  permissionsPolicy?: string | false;
  crossOriginEmbedderPolicy?: string | false;
  crossOriginOpenerPolicy?: string | false;
  crossOriginResourcePolicy?: string | false;
}

const defaultCSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export function enhancedSecurityHeaders(
  config: SecurityHeadersConfig = {}
): MiddlewareHandler {
  const {
    contentSecurityPolicy = defaultCSP,
    strictTransportSecurity = 'max-age=31536000; includeSubDomains',
    xFrameOptions = 'DENY',
    xContentTypeOptions = 'nosniff',
    referrerPolicy = 'strict-origin-when-cross-origin',
    permissionsPolicy = 'camera=(), microphone=(), geolocation=()',
    crossOriginEmbedderPolicy = false,
    crossOriginOpenerPolicy = 'same-origin',
    crossOriginResourcePolicy = 'same-origin',
  } = config;

  return async (c, next) => {
    await next();

    if (contentSecurityPolicy) {
      c.header('Content-Security-Policy', contentSecurityPolicy);
    }

    if (process.env.NODE_ENV === 'production' && strictTransportSecurity) {
      c.header('Strict-Transport-Security', strictTransportSecurity);
    }

    if (xFrameOptions) {
      c.header('X-Frame-Options', xFrameOptions);
    }

    if (xContentTypeOptions) {
      c.header('X-Content-Type-Options', xContentTypeOptions);
    }

    if (referrerPolicy) {
      c.header('Referrer-Policy', referrerPolicy);
    }

    if (permissionsPolicy) {
      c.header('Permissions-Policy', permissionsPolicy);
    }

    if (crossOriginEmbedderPolicy) {
      c.header('Cross-Origin-Embedder-Policy', crossOriginEmbedderPolicy);
    }

    if (crossOriginOpenerPolicy) {
      c.header('Cross-Origin-Opener-Policy', crossOriginOpenerPolicy);
    }

    if (crossOriginResourcePolicy) {
      c.header('Cross-Origin-Resource-Policy', crossOriginResourcePolicy);
    }

    c.header('X-DNS-Prefetch-Control', 'off');
    c.header('X-Download-Options', 'noopen');
    c.header('X-Permitted-Cross-Domain-Policies', 'none');
  };
}

export const apiSecurityHeaders = enhancedSecurityHeaders({
  contentSecurityPolicy: "default-src 'none'; frame-ancestors 'none'",
  xFrameOptions: 'DENY',
  crossOriginResourcePolicy: 'same-origin',
});

export function getSecurityHeadersForEnv(): SecurityHeadersConfig {
  if (process.env.NODE_ENV === 'production') {
    return {
      contentSecurityPolicy: defaultCSP,
      strictTransportSecurity: 'max-age=63072000; includeSubDomains; preload',
    };
  }
  
  return {
    contentSecurityPolicy: false,
    strictTransportSecurity: false,
  };
}