import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createBackup, isHealthyDatabaseFile, listBackups, moveDatabaseAside } from './backups';
import { checkIntegrity, openDatabase, type Database } from './database';
import { planMigrations, runMigrations } from './migrate';

export interface OpenLibraryResult {
  db: Database;
  /** Things the operator should know (shown as a warning in the control window). */
  warnings: string[];
  /** Set when a damaged database was replaced by a backup. */
  recoveredFrom?: string;
  migratedFrom?: number;
}

export interface OpenLibraryOptions {
  dbPath: string;
  backupDir: string;
  now?: () => Date;
}

function tryOpenHealthy(path: string): Database | null {
  let db: Database | null = null;
  try {
    db = openDatabase(path);
    if (checkIntegrity(db) === null) return db;
  } catch {
    // Not a database or unreadable.
  }
  db?.close();
  return null;
}

/**
 * Opens the library database safely (ARCHITECTURE §8):
 * 1. A damaged file is moved aside (never deleted) and the newest healthy backup restored.
 * 2. Before migrating an existing database, a backup is made.
 * 3. Pending migrations run, each in a transaction.
 */
export async function openLibrary(options: OpenLibraryOptions): Promise<OpenLibraryResult> {
  const now = options.now ?? (() => new Date());
  const warnings: string[] = [];
  let recoveredFrom: string | undefined;
  mkdirSync(dirname(options.dbPath), { recursive: true });

  let db = existsSync(options.dbPath)
    ? tryOpenHealthy(options.dbPath)
    : openDatabase(options.dbPath);
  if (!db) {
    const brokenAs = moveDatabaseAside(
      options.dbPath,
      `broken-${now().toISOString().replace(/[:.]/g, '-')}`,
    );
    const good = listBackups(options.backupDir).find((entry) => isHealthyDatabaseFile(entry.path));
    if (good) {
      copyFileSync(good.path, options.dbPath);
      recoveredFrom = good.fileName;
      warnings.push(
        `The library file was damaged. It was restored from the backup of ${good.createdAt.toLocaleString()}. The damaged file was kept as ${brokenAs}.`,
      );
    } else {
      warnings.push(
        `The library file was damaged and no backup was found. A new empty library was created. The damaged file was kept as ${brokenAs}.`,
      );
    }
    db = openDatabase(options.dbPath);
  }

  const plan = planMigrations(db);
  if (plan.pending.length > 0 && plan.current > 0) {
    await createBackup(db, options.backupDir, 'pre-migration', now());
  }
  runMigrations(db);

  return {
    db,
    warnings,
    ...(recoveredFrom ? { recoveredFrom } : {}),
    ...(plan.pending.length > 0 && plan.current > 0 ? { migratedFrom: plan.current } : {}),
  };
}
