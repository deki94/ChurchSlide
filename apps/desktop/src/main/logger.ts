import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  debug(scope: string, message: string, data?: unknown): void;
  info(scope: string, message: string, data?: unknown): void;
  warn(scope: string, message: string, data?: unknown): void;
  error(scope: string, message: string, data?: unknown): void;
  /** Last `lines` lines of the current log file (for diagnostics). */
  tail(lines: number): string[];
  readonly filePath: string;
}

export interface LoggerOptions {
  dir: string;
  /** Base file name without extension. */
  name?: string;
  /** Rotate when the current file would exceed this size. */
  maxBytes?: number;
  /** Number of rotated files kept besides the current one. */
  maxFiles?: number;
  /** Mirror lines to the console (development). */
  console?: boolean;
  now?: () => Date;
}

function serialize(data: unknown): string {
  if (data === undefined) return '';
  if (data instanceof Error)
    return ` ${JSON.stringify({ error: data.message, stack: data.stack })}`;
  try {
    return ` ${JSON.stringify(data)}`;
  } catch {
    return ' [unserializable]';
  }
}

/**
 * Small synchronous rotating file logger (ARCHITECTURE §4, R-REL-7).
 * Synchronous on purpose: lines are on disk even if the process dies right after.
 * Logging must never throw; failures are swallowed.
 */
export function createLogger(options: LoggerOptions): Logger {
  const name = options.name ?? 'main';
  const maxBytes = options.maxBytes ?? 5 * 1024 * 1024;
  const maxFiles = options.maxFiles ?? 5;
  const now = options.now ?? (() => new Date());
  const filePath = join(options.dir, `${name}.log`);
  const rotatedPath = (index: number) => join(options.dir, `${name}.${index}.log`);

  try {
    mkdirSync(options.dir, { recursive: true });
  } catch {
    // Ignore: writes will fail silently below.
  }

  const rotate = () => {
    rmSync(rotatedPath(maxFiles), { force: true });
    for (let index = maxFiles - 1; index >= 1; index--) {
      if (existsSync(rotatedPath(index))) renameSync(rotatedPath(index), rotatedPath(index + 1));
    }
    renameSync(filePath, rotatedPath(1));
  };

  const write = (level: LogLevel, scope: string, message: string, data?: unknown) => {
    const line = `${now().toISOString()} ${level.toUpperCase().padEnd(5)} [${scope}] ${message}${serialize(data)}\n`;
    if (options.console) {
      const method = level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log';
      console[method](line.trimEnd());
    }
    try {
      const size = existsSync(filePath) ? statSync(filePath).size : 0;
      if (size > 0 && size + Buffer.byteLength(line) > maxBytes) rotate();
      appendFileSync(filePath, line);
    } catch {
      // Never let logging break the app.
    }
  };

  return {
    filePath,
    debug: (scope, message, data) => write('debug', scope, message, data),
    info: (scope, message, data) => write('info', scope, message, data),
    warn: (scope, message, data) => write('warn', scope, message, data),
    error: (scope, message, data) => write('error', scope, message, data),
    tail(lines) {
      try {
        const content = readFileSync(filePath, 'utf8').trimEnd();
        return content === '' ? [] : content.split('\n').slice(-lines);
      } catch {
        return [];
      }
    },
  };
}
