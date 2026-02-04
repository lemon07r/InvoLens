type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

interface LogContext {
  requestId?: string;
  userId?: string;
  workspaceId?: string;
  method?: string;
  path?: string;
  [key: string]: unknown;
}

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: LogContext;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
  duration?: number;
  [key: string]: unknown;
}

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  fatal: 4,
};

function getLogLevel(): LogLevel {
  const env = process.env.LOG_LEVEL?.toLowerCase() as LogLevel;
  if (env && LOG_LEVELS[env] !== undefined) {
    return env;
  }
  return process.env.NODE_ENV === 'production' ? 'info' : 'debug';
}

function shouldLog(level: LogLevel): boolean {
  const currentLevel = getLogLevel();
  return LOG_LEVELS[level] >= LOG_LEVELS[currentLevel];
}

function formatError(err: unknown): LogEntry['error'] | undefined {
  if (err instanceof Error) {
    return {
      name: err.name,
      message: err.message,
      stack: process.env.NODE_ENV !== 'production' ? err.stack : undefined,
    };
  }
  if (typeof err === 'string') {
    return {
      name: 'Error',
      message: err,
    };
  }
  return undefined;
}

function formatLogEntry(
  level: LogLevel,
  message: string,
  context?: LogContext | string,
  extra?: Record<string, unknown>
): LogEntry {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    message,
  };

  if (typeof context === 'string') {
    entry.message = `${message}: ${context}`;
  } else if (context) {
    entry.context = context;
  }

  if (extra) {
    Object.assign(entry, extra);
  }

  return entry;
}

function formatForConsole(entry: LogEntry): string {
  const isProd = process.env.NODE_ENV === 'production';
  
  if (isProd) {
    return JSON.stringify(entry);
  }

  const levelColors: Record<LogLevel, string> = {
    debug: '\x1b[90m',
    info: '\x1b[36m',
    warn: '\x1b[33m',
    error: '\x1b[31m',
    fatal: '\x1b[35m',
  };
  const reset = '\x1b[0m';
  const dim = '\x1b[2m';
  
  const color = levelColors[entry.level];
  const time = new Date(entry.timestamp).toLocaleTimeString();
  
  let output = `${dim}${time}${reset} ${color}${entry.level.toUpperCase().padEnd(5)}${reset} ${entry.message}`;
  
  if (entry.context?.requestId) {
    output += ` ${dim}[${entry.context.requestId.substring(0, 8)}]${reset}`;
  }
  
  if (entry.duration !== undefined) {
    output += ` ${dim}(${entry.duration}ms)${reset}`;
  }
  
  if (entry.error) {
    output += `\n  ${color}${entry.error.name}: ${entry.error.message}${reset}`;
    if (entry.error.stack) {
      output += `\n${dim}${entry.error.stack.split('\n').slice(1).join('\n')}${reset}`;
    }
  }
  
  return output;
}

function log(level: LogLevel, message: string, context?: LogContext | string, extra?: Record<string, unknown>): void {
  if (!shouldLog(level)) return;

  const entry = formatLogEntry(level, message, context, extra);
  const output = formatForConsole(entry);

  switch (level) {
    case 'debug':
    case 'info':
      console.log(output);
      break;
    case 'warn':
      console.warn(output);
      break;
    case 'error':
    case 'fatal':
      console.error(output);
      break;
  }
}

export const logger = {
  debug(message: string, context?: LogContext | string): void {
    log('debug', message, context);
  },

  info(message: string, context?: LogContext | string, extra?: Record<string, unknown>): void {
    log('info', message, context, extra);
  },

  warn(message: string, context?: LogContext | string, extra?: Record<string, unknown>): void {
    log('warn', message, context, extra);
  },

  error(message: string, err?: unknown, context?: LogContext): void {
    const extra: Record<string, unknown> = {};
    const formattedError = formatError(err);
    if (formattedError) {
      extra.error = formattedError;
    }
    log('error', message, context, extra);
  },

  fatal(message: string, err?: unknown, context?: LogContext): void {
    const extra: Record<string, unknown> = {};
    const formattedError = formatError(err);
    if (formattedError) {
      extra.error = formattedError;
    }
    log('fatal', message, context, extra);
  },

  timed<T>(operation: string, context?: LogContext): {
    success: (result?: T) => T | undefined;
    failure: (err: unknown) => never;
  } {
    const start = Date.now();
    
    return {
      success: (result?: T) => {
        const duration = Date.now() - start;
        log('info', `${operation} completed`, context, { duration });
        return result;
      },
      failure: (err: unknown) => {
        const duration = Date.now() - start;
        log('error', `${operation} failed`, context, { 
          duration, 
          error: formatError(err) 
        });
        throw err;
      },
    };
  },

  child(baseContext: LogContext) {
    return {
      debug: (message: string, context?: LogContext) => 
        logger.debug(message, { ...baseContext, ...context }),
      info: (message: string, context?: LogContext, extra?: Record<string, unknown>) => 
        logger.info(message, { ...baseContext, ...context }, extra),
      warn: (message: string, context?: LogContext, extra?: Record<string, unknown>) => 
        logger.warn(message, { ...baseContext, ...context }, extra),
      error: (message: string, err?: unknown, context?: LogContext) => 
        logger.error(message, err, { ...baseContext, ...context }),
      fatal: (message: string, err?: unknown, context?: LogContext) => 
        logger.fatal(message, err, { ...baseContext, ...context }),
      timed: <T>(operation: string, context?: LogContext) =>
        logger.timed<T>(operation, { ...baseContext, ...context }),
    };
  },
};

export type Logger = typeof logger;
export type ChildLogger = ReturnType<typeof logger.child>;