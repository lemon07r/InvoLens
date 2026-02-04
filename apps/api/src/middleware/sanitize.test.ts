import { describe, expect, test } from 'bun:test';
import { sanitizeString, sanitizeObject, sanitizeFilename, escapeHtml } from './sanitize';

describe('Sanitize Middleware', () => {
  describe('sanitizeString', () => {
    test('detects script tags', () => {
      const input = '<script>alert("XSS")</script>';
      const result = sanitizeString(input);
      expect(result.isClean).toBe(false);
      expect(result.threats).toContain('XSS attempt detected');
    });

    test('detects javascript: protocol', () => {
      const input = 'javascript:alert("XSS")';
      const result = sanitizeString(input);
      expect(result.isClean).toBe(false);
    });

    test('detects onclick handlers', () => {
      const input = '<img onclick="alert(1)" src="x">';
      const result = sanitizeString(input);
      expect(result.isClean).toBe(false);
    });

    test('detects SQL injection UNION SELECT', () => {
      const input = "'; UNION SELECT * FROM users --";
      const result = sanitizeString(input);
      expect(result.isClean).toBe(false);
      expect(result.threats).toContain('SQL injection attempt detected');
    });

    test('detects SQL injection DROP TABLE', () => {
      const input = "'; DROP TABLE users; --";
      const result = sanitizeString(input);
      expect(result.isClean).toBe(false);
    });

    test('detects path traversal', () => {
      const input = '../../../etc/passwd';
      const result = sanitizeString(input);
      expect(result.isClean).toBe(false);
      expect(result.threats).toContain('Path traversal attempt detected');
    });

    test('allows clean input', () => {
      const input = 'Hello, this is a normal message!';
      const result = sanitizeString(input);
      expect(result.isClean).toBe(true);
      expect(result.threats.length).toBe(0);
    });

    test('allows invoice data', () => {
      const input = 'Invoice #12345 - $1,234.56 - Acme Corp';
      const result = sanitizeString(input);
      expect(result.isClean).toBe(true);
    });
  });

  describe('sanitizeObject', () => {
    test('detects threats in nested objects', () => {
      const input = {
        name: 'John',
        bio: '<script>alert("XSS")</script>',
        address: {
          street: '123 Main St',
          note: "'; DROP TABLE users; --",
        },
      };
      const result = sanitizeObject(input);
      expect(result.isClean).toBe(false);
      expect(result.threats.length).toBeGreaterThan(0);
    });

    test('detects threats in arrays', () => {
      const input = {
        items: ['safe', '<script>bad</script>', 'also safe'],
      };
      const result = sanitizeObject(input);
      expect(result.isClean).toBe(false);
    });

    test('allows clean nested objects', () => {
      const input = {
        invoiceNumber: 'INV-001',
        supplier: {
          name: 'Acme Corp',
          address: '123 Business Way',
        },
        lineItems: [
          { description: 'Widget', quantity: 10, price: 25.99 },
          { description: 'Gadget', quantity: 5, price: 49.99 },
        ],
        total: 509.85,
      };
      const result = sanitizeObject(input);
      expect(result.isClean).toBe(true);
    });

    test('deduplicates threat types', () => {
      const input = {
        field1: '<script>bad</script>',
        field2: '<script>also bad</script>',
        field3: '<script>more bad</script>',
      };
      const result = sanitizeObject(input);
      expect(result.threats.length).toBe(1);
    });
  });

  describe('sanitizeFilename', () => {
    test('removes path traversal characters', () => {
      const filename = '../../../etc/passwd';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).not.toContain('..');
    });

    test('removes special characters', () => {
      const filename = 'file<>:"/\\|?*name.pdf';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).not.toContain('<');
      expect(sanitized).not.toContain('>');
      expect(sanitized).not.toContain(':');
    });

    test('removes leading dots', () => {
      const filename = '...hidden.txt';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized.startsWith('.')).toBe(false);
    });

    test('truncates long filenames', () => {
      const longName = 'a'.repeat(300) + '.pdf';
      const sanitized = sanitizeFilename(longName);
      expect(sanitized.length).toBeLessThanOrEqual(255);
      expect(sanitized.endsWith('.pdf')).toBe(true);
    });

    test('handles normal filenames', () => {
      const filename = 'invoice-2024-001.pdf';
      const sanitized = sanitizeFilename(filename);
      expect(sanitized).toBe(filename);
    });

    test('returns unnamed for empty string', () => {
      const sanitized = sanitizeFilename('');
      expect(sanitized).toBe('unnamed');
    });
  });

  describe('escapeHtml', () => {
    test('escapes less than sign', () => {
      expect(escapeHtml('<')).toBe('&lt;');
    });

    test('escapes greater than sign', () => {
      expect(escapeHtml('>')).toBe('&gt;');
    });

    test('escapes ampersand', () => {
      expect(escapeHtml('&')).toBe('&amp;');
    });

    test('escapes double quotes', () => {
      expect(escapeHtml('"')).toBe('&quot;');
    });

    test('escapes single quotes', () => {
      expect(escapeHtml("'")).toBe('&#039;');
    });

    test('escapes full HTML tag', () => {
      expect(escapeHtml('<script>alert("XSS")</script>')).toBe(
        '&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;'
      );
    });
  });
});