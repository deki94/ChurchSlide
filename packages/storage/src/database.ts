import { DatabaseSync } from 'node:sqlite';

export type SqlValue = null | number | bigint | string | Uint8Array;
export type Row = Record<string, SqlValue>;

/**
 * The only place that touches the SQLite driver (built-in `node:sqlite`, ADR-0004).
 * Everything else uses this small interface, so the driver can be swapped.
 */
export interface Database {
  exec(sql: string): void;
  run(sql: string, ...params: SqlValue[]): { changes: number };
  get<T extends Row = Row>(sql: string, ...params: SqlValue[]): T | undefined;
  all<T extends Row = Row>(sql: string, ...params: SqlValue[]): T[];
  /** Runs `fn` in a transaction; rolls back if it throws. */
  transaction<T>(fn: () => T): T;
  /** Total rows changed through this connection since it was opened. */
  totalChanges(): number;
  close(): void;
  readonly path: string;
  /** Escape hatch for the backup API. */
  readonly raw: DatabaseSync;
}

export interface OpenOptions {
  readOnly?: boolean;
}

/** Opens (or creates) a database file with safe defaults for a desktop app. */
export function openDatabase(path: string, options: OpenOptions = {}): Database {
  const raw = new DatabaseSync(path, { readOnly: options.readOnly ?? false });
  if (!options.readOnly) {
    // WAL: readers never block the writer, and crash-safe. FULL sync: a committed change
    // survives a power cut (data volume is small, so the cost does not matter).
    raw.exec('PRAGMA journal_mode = WAL');
    raw.exec('PRAGMA synchronous = FULL');
  }
  raw.exec('PRAGMA foreign_keys = ON');
  raw.exec('PRAGMA busy_timeout = 5000');

  let depth = 0;
  const db: Database = {
    path,
    raw,
    exec: (sql) => raw.exec(sql),
    run: (sql, ...params) => {
      const result = raw.prepare(sql).run(...params);
      return { changes: Number(result.changes) };
    },
    get: <T extends Row>(sql: string, ...params: SqlValue[]) =>
      raw.prepare(sql).get(...params) as T | undefined,
    all: <T extends Row>(sql: string, ...params: SqlValue[]) =>
      raw.prepare(sql).all(...params) as T[],
    transaction<T>(fn: () => T): T {
      // Nested calls use savepoints so inner helpers can be transactional too.
      const name = `sp${depth}`;
      raw.exec(depth === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${name}`);
      depth++;
      try {
        const result = fn();
        depth--;
        raw.exec(depth === 0 ? 'COMMIT' : `RELEASE ${name}`);
        return result;
      } catch (error) {
        depth--;
        raw.exec(depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${name}; RELEASE ${name}`);
        throw error;
      }
    },
    totalChanges: () =>
      Number((raw.prepare('SELECT total_changes() AS n').get() as { n: number }).n),
    close: () => {
      if (raw.isOpen) raw.close();
    },
  };
  return db;
}

/** Runs SQLite's integrity check. Returns null when the database is healthy. */
export function checkIntegrity(db: Database): string | null {
  const rows = db.all<{ quick_check: string }>('PRAGMA quick_check');
  const messages = rows.map((row) => row.quick_check);
  return messages.length === 1 && messages[0] === 'ok' ? null : messages.join('; ');
}
