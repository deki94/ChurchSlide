import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { backup } from 'node:sqlite';
import { checkIntegrity, openDatabase, type Database } from './database';

export type BackupReason =
  'startup' | 'exit' | 'periodic' | 'manual' | 'pre-migration' | 'pre-restore';

export interface BackupEntry {
  fileName: string;
  path: string;
  createdAt: Date;
  reason: string;
}

const NAME_PATTERN = /^library-(\d{8})T(\d{6})(\d{3})?Z-([a-z-]+)\.db$/;

function stamp(date: Date): string {
  // 20261219T150000123Z: sortable, safe in file names, UTC.
  return date.toISOString().replace(/[-:]/g, '').replace('.', '');
}

export function backupFileName(date: Date, reason: BackupReason): string {
  return `library-${stamp(date)}-${reason}.db`;
}

export function parseBackupFileName(fileName: string): { createdAt: Date; reason: string } | null {
  const match = NAME_PATTERN.exec(fileName);
  if (!match) return null;
  const [, day = '', time = '', millis = '000', reason = ''] = match;
  const iso = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}T${time.slice(0, 2)}:${time.slice(2, 4)}:${time.slice(4, 6)}.${millis}Z`;
  const createdAt = new Date(iso);
  return Number.isNaN(createdAt.getTime()) ? null : { createdAt, reason };
}

/** Newest first. Ignores unrelated files. */
export function listBackups(dir: string): BackupEntry[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((fileName) => {
      const parsed = parseBackupFileName(fileName);
      return parsed ? { fileName, path: join(dir, fileName), ...parsed } : null;
    })
    .filter((entry): entry is BackupEntry => entry !== null)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/** Copies a live database to the backup folder (SQLite online backup, safe while in use). */
export async function createBackup(
  db: Database,
  dir: string,
  reason: BackupReason,
  now: Date = new Date(),
): Promise<BackupEntry> {
  mkdirSync(dir, { recursive: true });
  const fileName = backupFileName(now, reason);
  const finalPath = join(dir, fileName);
  const tempPath = `${finalPath}.partial`;
  rmSync(tempPath, { force: true });
  await backup(db.raw, tempPath);
  renameSync(tempPath, finalPath);
  return { fileName, path: finalPath, createdAt: now, reason };
}

export interface RetentionPolicy {
  keepLast: number;
  dailyDays: number;
  weeklyWeeks: number;
}

/** ARCHITECTURE §8: last 10 + one per day for 7 days + one per week for 8 weeks. */
export const DEFAULT_RETENTION: RetentionPolicy = { keepLast: 10, dailyDays: 7, weeklyWeeks: 8 };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Decides which backups to keep. Pure: no file access.
 * Keeps the newest `keepLast`, plus the newest backup of each of the last `dailyDays`
 * days and of each of the last `weeklyWeeks` weeks.
 */
export function selectBackupsToKeep(
  entries: readonly Pick<BackupEntry, 'fileName' | 'createdAt'>[],
  now: Date,
  policy: RetentionPolicy = DEFAULT_RETENTION,
): Set<string> {
  const newestFirst = [...entries].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const keep = new Set(newestFirst.slice(0, policy.keepLast).map((e) => e.fileName));
  const seenDays = new Set<number>();
  const seenWeeks = new Set<number>();
  for (const entry of newestFirst) {
    const age = now.getTime() - entry.createdAt.getTime();
    const day = Math.floor(age / DAY_MS);
    const week = Math.floor(age / (7 * DAY_MS));
    if (day < policy.dailyDays && !seenDays.has(day)) {
      seenDays.add(day);
      keep.add(entry.fileName);
    }
    if (week < policy.weeklyWeeks && !seenWeeks.has(week)) {
      seenWeeks.add(week);
      keep.add(entry.fileName);
    }
  }
  return keep;
}

/** Deletes backups outside the retention policy. Returns the deleted file names. */
export function pruneBackups(
  dir: string,
  now: Date = new Date(),
  policy = DEFAULT_RETENTION,
): string[] {
  const entries = listBackups(dir);
  const keep = selectBackupsToKeep(entries, now, policy);
  const removed: string[] = [];
  for (const entry of entries) {
    if (!keep.has(entry.fileName)) {
      rmSync(entry.path, { force: true });
      removed.push(entry.fileName);
    }
  }
  return removed;
}

/** True when the file is a readable, healthy SQLite database. */
export function isHealthyDatabaseFile(path: string): boolean {
  try {
    const db = openDatabase(path, { readOnly: true });
    try {
      return checkIntegrity(db) === null;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

const SIDE_FILES = ['', '-wal', '-shm'];

/** Moves a database and its WAL/SHM files aside, e.g. `library.db.broken-<stamp>`. Never deletes. */
export function moveDatabaseAside(dbPath: string, suffix: string): string {
  const target = `${dbPath}.${suffix}`;
  for (const side of SIDE_FILES) {
    if (existsSync(dbPath + side)) renameSync(dbPath + side, target + side);
  }
  return target;
}

/**
 * Replaces the database file with a backup. The database must be closed.
 * The current file is kept as `library.db.before-restore-<stamp>`.
 */
export function restoreBackup(backupPath: string, dbPath: string, now: Date = new Date()): string {
  if (!isHealthyDatabaseFile(backupPath)) {
    throw new Error(`Backup ${basename(backupPath)} is damaged and cannot be restored.`);
  }
  const keptAs = moveDatabaseAside(dbPath, `before-restore-${stamp(now)}`);
  copyFileSync(backupPath, dbPath);
  return keptAs;
}
