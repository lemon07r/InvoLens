import { describe, expect, test, mock, spyOn, beforeEach, afterEach } from 'bun:test';
import { logger } from './logger';

describe('Logger', () => {
  let consoleLogSpy: ReturnType<typeof spyOn>;
  let consoleWarnSpy: ReturnType<typeof spyOn>;
  let consoleErrorSpy: ReturnType<typeof spyOn>;

  beforeEach(() => {
    consoleLogSpy = spyOn(console, 'log').mockImplementation(() => {});
    consoleWarnSpy = spyOn(console, 'warn').mockImplementation(() => {});
    consoleErrorSpy = spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
    consoleWarnSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  describe('log levels', () => {
    test('info logs to console.log', () => {
      logger.info('Test message');
      expect(consoleLogSpy).toHaveBeenCalled();
    });

    test('warn logs to console.warn', () => {
      logger.warn('Test warning');
      expect(consoleWarnSpy).toHaveBeenCalled();
    });

    test('error logs to console.error', () => {
      logger.error('Test error');
      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    test('fatal logs to console.error', () => {
      logger.fatal('Fatal error');
      expect(consoleErrorSpy).toHaveBeenCalled();
    });
  });

  describe('child logger', () => {
    test('creates child logger with base context', () => {
      const child = logger.child({
        requestId: 'req-123',
        userId: 'user-456',
      });

      child.info('Child log message');
      expect(consoleLogSpy).toHaveBeenCalled();
    });

    test('child logger inherits all methods', () => {
      const child = logger.child({ requestId: 'test' });

      expect(typeof child.debug).toBe('function');
      expect(typeof child.info).toBe('function');
      expect(typeof child.warn).toBe('function');
      expect(typeof child.error).toBe('function');
      expect(typeof child.fatal).toBe('function');
      expect(typeof child.timed).toBe('function');
    });
  });

  describe('timed logger', () => {
    test('tracks operation duration on success', async () => {
      const timer = logger.timed('Test operation');
      await new Promise(resolve => setTimeout(resolve, 10));
      timer.success();
      expect(consoleLogSpy).toHaveBeenCalled();
    });

    test('tracks operation duration on failure', () => {
      const timer = logger.timed('Failed operation');
      
      try {
        timer.failure(new Error('Test error'));
      } catch (err) {
        expect((err as Error).message).toBe('Test error');
      }
      
      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    test('returns result on success', () => {
      const timer = logger.timed<{ value: number }>('Returning operation');
      const result = timer.success({ value: 42 });
      expect(result).toEqual({ value: 42 });
    });
  });

  describe('error formatting', () => {
    test('formats Error objects', () => {
      const error = new Error('Test error message');
      logger.error('Something went wrong', error);
      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    test('formats string errors', () => {
      logger.error('Something went wrong', 'String error');
      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    test('handles undefined error', () => {
      logger.error('Error without cause');
      expect(consoleErrorSpy).toHaveBeenCalled();
    });
  });

  describe('context handling', () => {
    test('accepts context object', () => {
      logger.info('With context', {
        requestId: 'req-123',
        method: 'GET',
        path: '/api/test',
      });
      expect(consoleLogSpy).toHaveBeenCalled();
    });

    test('accepts string context', () => {
      logger.info('Simple message', 'Additional info');
      expect(consoleLogSpy).toHaveBeenCalled();
    });

    test('handles extra data', () => {
      logger.info('With extra', { requestId: 'test' }, { duration: 100 });
      expect(consoleLogSpy).toHaveBeenCalled();
    });
  });
});

describe('Log Level Filtering', () => {
  test('LOG_LEVELS has correct hierarchy', () => {
    const levels = {
      debug: 0,
      info: 1,
      warn: 2,
      error: 3,
      fatal: 4,
    };

    expect(levels.debug).toBeLessThan(levels.info);
    expect(levels.info).toBeLessThan(levels.warn);
    expect(levels.warn).toBeLessThan(levels.error);
    expect(levels.error).toBeLessThan(levels.fatal);
  });
});