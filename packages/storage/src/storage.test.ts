import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  backupFileName,
  createBackup,
  listBackups,
  parseBackupFileName,
  pruneBackups,
  restoreBackup,
  selectBackupsToKeep,
} from './backups';
import { checkIntegrity, openDatabase, type Database } from './database';
import { openLibrary } from './library';
import { DatabaseTooNewError, planMigrations, runMigrations, schemaVersion } from './migrate';
import { MIGRATIONS, type Migration } from './migrations';

const dirs: string[] = [];
const open: Database[] = [];
const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'cs-storage-'));
  dirs.push(dir);
  return dir;
};
const track = (db: Database) => {
  open.push(db);
  return db;
};
afterEach(() => {
  for (const db of open.splice(0)) db.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const setMeta = (db: Database, key: string, value: string) =>
  db.run('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', key, value);
const getMeta = (db: Database, key: string) =>
  db.get<{ value: string }>('SELECT value FROM app_meta WHERE key = ?', key)?.value;

describe('database', () => {
  it('uses WAL and foreign keys', () => {
    const db = track(openDatabase(join(tempDir(), 'a.db')));
    expect(db.get<{ journal_mode: string }>('PRAGMA journal_mode')?.journal_mode).toBe('wal');
    expect(db.get<{ foreign_keys: number }>('PRAGMA foreign_keys')?.foreign_keys).toBe(1);
    expect(checkIntegrity(db)).toBeNull();
  });

  it('rolls back a failed transaction, including nested ones', () => {
    const db = track(openDatabase(join(tempDir(), 'a.db')));
    runMigrations(db);
    expect(() =>
      db.transaction(() => {
        setMeta(db, 'a', '1');
        db.transaction(() => setMeta(db, 'b', '2'));
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(getMeta(db, 'a')).toBeUndefined();
    expect(getMeta(db, 'b')).toBeUndefined();

    db.transaction(() => {
      setMeta(db, 'outer', '1');
      expect(() =>
        db.transaction(() => {
          setMeta(db, 'inner', '2');
          throw new Error('inner');
        }),
      ).toThrow('inner');
    });
    expect(getMeta(db, 'outer')).toBe('1');
    expect(getMeta(db, 'inner')).toBeUndefined();
  });

  it('counts changes for "changed since last backup" checks', () => {
    const db = track(openDatabase(join(tempDir(), 'a.db')));
    runMigrations(db);
    const before = db.totalChanges();
    setMeta(db, 'x', 'y');
    expect(db.totalChanges()).toBe(before + 1);
  });
});

describe('migrations', () => {
  it('migrates a new database to the latest version', () => {
    const db = track(openDatabase(join(tempDir(), 'a.db')));
    const plan = runMigrations(db);
    expect(plan.current).toBe(0);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    expect(planMigrations(db).pending).toEqual([]);
  });

  it('leaves the previous version intact when a migration fails', () => {
    const db = track(openDatabase(join(tempDir(), 'a.db')));
    const broken: Migration[] = [
      ...MIGRATIONS,
      { version: MIGRATIONS.length + 1, name: 'bad', sql: 'CREATE TABLE x (; nonsense' },
    ];
    runMigrations(db);
    expect(() => runMigrations(db, broken)).toThrow();
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
  });

  it('refuses a database from a newer app version', () => {
    const db = track(openDatabase(join(tempDir(), 'a.db')));
    db.exec('PRAGMA user_version = 999');
    expect(() => planMigrations(db)).toThrow(DatabaseTooNewError);
  });

  it('rejects gaps in migration numbering', () => {
    const db = track(openDatabase(join(tempDir(), 'a.db')));
    expect(() => runMigrations(db, [{ version: 2, name: 'x', sql: '' }])).toThrow(/expected 1/);
  });
});

describe('backups', () => {
  it('round-trips backup file names', () => {
    const date = new Date('2026-12-19T15:04:05.678Z');
    const name = backupFileName(date, 'pre-migration');
    expect(name).toBe('library-20261219T150405678Z-pre-migration.db');
    expect(parseBackupFileName(name)).toEqual({ createdAt: date, reason: 'pre-migration' });
    expect(parseBackupFileName('notes.txt')).toBeNull();
  });

  it('creates, lists and restores a backup', async () => {
    const dir = tempDir();
    const dbPath = join(dir, 'library.db');
    const backupDir = join(dir, 'backups');
    let db = openDatabase(dbPath);
    runMigrations(db);
    setMeta(db, 'song', 'Amazing grace');
    const entry = await createBackup(db, backupDir, 'manual', new Date('2026-12-19T10:00:00Z'));
    setMeta(db, 'song', 'changed later');
    db.close();

    expect(listBackups(backupDir).map((e) => e.fileName)).toEqual([entry.fileName]);
    const keptAs = restoreBackup(entry.path, dbPath, new Date('2026-12-19T11:00:00Z'));
    expect(existsSync(keptAs)).toBe(true);

    db = track(openDatabase(dbPath));
    expect(getMeta(db, 'song')).toBe('Amazing grace');
  });

  it('refuses to restore a damaged backup and keeps the current database', () => {
    const dir = tempDir();
    const dbPath = join(dir, 'library.db');
    const db = openDatabase(dbPath);
    runMigrations(db);
    db.close();
    const bad = join(dir, 'library-20261219T100000000Z-manual.db');
    writeFileSync(bad, 'not a database');
    expect(() => restoreBackup(bad, dbPath)).toThrow(/damaged/);
    expect(existsSync(dbPath)).toBe(true);
  });

  it('keeps the last 10, one per day for 7 days and one per week for 8 weeks', () => {
    const now = new Date('2026-12-31T12:00:00Z');
    const hours = (h: number) => new Date(now.getTime() - h * 3600_000);
    const entries = [
      // 15 backups today, every 15 minutes
      ...Array.from({ length: 15 }, (_, i) => ({
        fileName: `today-${i}`,
        createdAt: hours(i * 0.25),
      })),
      // one per day for 20 days
      ...Array.from({ length: 20 }, (_, d) => ({
        fileName: `day-${d + 1}`,
        createdAt: hours((d + 1) * 24 + 1),
      })),
      { fileName: 'ancient', createdAt: hours(24 * 365) },
    ];
    const keep = selectBackupsToKeep(entries, now);
    expect([...keep].filter((n) => n.startsWith('today-')).length).toBe(10);
    for (let d = 1; d <= 6; d++) expect(keep.has(`day-${d}`)).toBe(true);
    expect(keep.has('ancient')).toBe(false);
    expect(keep.has('day-19')).toBe(false); // week 2 already has a newer one (day-14)
  });

  it('prunes old backups from disk', async () => {
    const dir = tempDir();
    const db = track(openDatabase(join(dir, 'library.db')));
    runMigrations(db);
    const now = new Date('2026-12-19T12:00:00Z');
    for (let i = 0; i < 12; i++) {
      await createBackup(db, join(dir, 'b'), 'periodic', new Date(now.getTime() - i * 60_000));
    }
    await createBackup(db, join(dir, 'b'), 'periodic', new Date('2025-01-01T00:00:00Z'));
    const removed = pruneBackups(join(dir, 'b'), now);
    expect(removed).toContain('library-20250101T000000000Z-periodic.db');
    expect(readdirSync(join(dir, 'b'))).toHaveLength(10);
  });
});

describe('openLibrary', () => {
  it('creates and migrates a new library', async () => {
    const dir = tempDir();
    const result = await openLibrary({
      dbPath: join(dir, 'library.db'),
      backupDir: join(dir, 'backups'),
    });
    track(result.db);
    expect(result.warnings).toEqual([]);
    expect(schemaVersion(result.db)).toBe(MIGRATIONS.length);
  });

  it('replaces a damaged library with the newest healthy backup', async () => {
    const dir = tempDir();
    const dbPath = join(dir, 'library.db');
    const backupDir = join(dir, 'backups');
    const first = await openLibrary({ dbPath, backupDir });
    setMeta(first.db, 'church', 'Grace Chapel');
    await createBackup(first.db, backupDir, 'manual', new Date('2026-12-18T10:00:00Z'));
    first.db.close();
    writeFileSync(
      join(backupDir, 'library-20261219T100000000Z-manual.db'),
      'garbage, newer but damaged',
    );
    writeFileSync(dbPath, 'this is not a database any more');
    rmSync(`${dbPath}-wal`, { force: true });

    const result = await openLibrary({
      dbPath,
      backupDir,
      now: () => new Date('2026-12-19T12:00:00Z'),
    });
    track(result.db);
    expect(result.recoveredFrom).toBe('library-20261218T100000000Z-manual.db');
    expect(result.warnings[0]).toContain('restored from the backup');
    expect(getMeta(result.db, 'church')).toBe('Grace Chapel');
    expect(readdirSync(dir).some((n) => n.startsWith('library.db.broken-'))).toBe(true);
  });

  it('starts empty but keeps the damaged file when there is no backup', async () => {
    const dir = tempDir();
    const dbPath = join(dir, 'library.db');
    writeFileSync(dbPath, 'garbage');
    const result = await openLibrary({ dbPath, backupDir: join(dir, 'backups') });
    track(result.db);
    expect(result.warnings[0]).toContain('no backup was found');
    expect(schemaVersion(result.db)).toBe(MIGRATIONS.length);
    expect(readdirSync(dir).some((n) => n.startsWith('library.db.broken-'))).toBe(true);
  });
});
