import { statSync } from 'node:fs';
import {
  createBackup,
  listBackups,
  openLibrary,
  pruneBackups,
  restoreBackup,
  FolderRepository,
  MediaRepository,
  PlaylistRepository,
  SongRepository,
  ThemeRepository,
  type BackupReason,
  type Database,
} from '@churchslide/storage';
import type { BackupInfo } from '../shared/ipc';
import type { Logger } from './logger';

const PERIODIC_BACKUP_MS = 15 * 60 * 1000;

/**
 * Owns the library database (ADR-0004): safe open, automatic backups
 * (start, every 15 min when changed, clean exit) and restore (ARCHITECTURE §8).
 */
export class LibraryService {
  private timer: NodeJS.Timeout | null = null;
  private changesAtLastBackup = -1;
  private backupInFlight: Promise<void> | null = null;
  private songRepository: SongRepository | null = null;
  private themeRepository: ThemeRepository | null = null;
  private playlistRepository: PlaylistRepository | null = null;
  private mediaRepository: MediaRepository | null = null;
  private folderRepository: FolderRepository | null = null;

  private constructor(
    private db: Database | null,
    private readonly dbPath: string,
    private readonly backupDir: string,
    private readonly logger: Logger,
    readonly warnings: string[],
  ) {}

  static async open(dbPath: string, backupDir: string, logger: Logger): Promise<LibraryService> {
    try {
      const result = await openLibrary({ dbPath, backupDir });
      for (const warning of result.warnings) logger.warn('library', warning);
      if (result.migratedFrom !== undefined) {
        logger.info('library', `migrated from schema ${result.migratedFrom}`);
      }
      const service = new LibraryService(result.db, dbPath, backupDir, logger, result.warnings);
      service.themes?.ensureBuiltIns(new Date());
      await service.backup('startup');
      service.timer = setInterval(
        () => void service.backupIfChanged('periodic'),
        PERIODIC_BACKUP_MS,
      );
      return service;
    } catch (error) {
      // The live show must work even without the library.
      logger.error('library', 'could not open the library', error);
      const message = error instanceof Error ? error.message : String(error);
      return new LibraryService(null, dbPath, backupDir, logger, [
        `The song library could not be opened: ${message}`,
      ]);
    }
  }

  get database(): Database | null {
    return this.db;
  }

  /** Null when the library could not be opened. */
  get media(): MediaRepository | null {
    if (!this.db) return null;
    this.mediaRepository ??= new MediaRepository(this.db);
    return this.mediaRepository;
  }

  /** Null when the library could not be opened. */
  get folders(): FolderRepository | null {
    if (!this.db) return null;
    this.folderRepository ??= new FolderRepository(this.db);
    return this.folderRepository;
  }

  /** Null when the library could not be opened. */
  get playlists(): PlaylistRepository | null {
    if (!this.db) return null;
    this.playlistRepository ??= new PlaylistRepository(this.db);
    return this.playlistRepository;
  }

  /** Null when the library could not be opened. */
  get themes(): ThemeRepository | null {
    if (!this.db) return null;
    this.themeRepository ??= new ThemeRepository(this.db);
    return this.themeRepository;
  }

  /** Null when the library could not be opened. */
  get songs(): SongRepository | null {
    if (!this.db) return null;
    this.songRepository ??= new SongRepository(this.db);
    return this.songRepository;
  }

  listBackups(): BackupInfo[] {
    return listBackups(this.backupDir).map((entry) => ({
      fileName: entry.fileName,
      createdAt: entry.createdAt.toISOString(),
      reason: entry.reason,
      sizeBytes: statSync(entry.path, { throwIfNoEntry: false })?.size ?? 0,
    }));
  }

  async backup(reason: BackupReason): Promise<void> {
    const db = this.db;
    if (!db) return;
    if (this.backupInFlight) await this.backupInFlight;
    this.backupInFlight = (async () => {
      try {
        const changes = db.totalChanges();
        const entry = await createBackup(db, this.backupDir, reason);
        this.changesAtLastBackup = changes;
        const removed = pruneBackups(this.backupDir);
        this.logger.info('library', `backup ${entry.fileName}`, { removed: removed.length });
      } catch (error) {
        this.logger.error('library', `backup (${reason}) failed`, error);
      }
    })();
    await this.backupInFlight;
    this.backupInFlight = null;
  }

  async backupIfChanged(reason: BackupReason): Promise<void> {
    if (this.db && this.db.totalChanges() !== this.changesAtLastBackup) await this.backup(reason);
  }

  /** Clean exit: back up if anything changed, then close. */
  async close(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.backupIfChanged('exit');
    this.db?.close();
    this.db = null;
    this.songRepository = null;
    this.themeRepository = null;
    this.playlistRepository = null;
    this.mediaRepository = null;
    this.folderRepository = null;
  }

  /**
   * Replaces the library with a backup. Makes a safety backup first; the database is
   * closed afterwards, so the caller must restart the app.
   */
  async restore(fileName: string): Promise<void> {
    const entry = listBackups(this.backupDir).find((backup) => backup.fileName === fileName);
    if (!entry) throw new Error('That backup no longer exists.');
    await this.backup('pre-restore');
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.db?.close();
    this.db = null;
    this.songRepository = null;
    this.themeRepository = null;
    this.playlistRepository = null;
    this.mediaRepository = null;
    this.folderRepository = null;
    const keptAs = restoreBackup(entry.path, this.dbPath);
    this.logger.warn('library', `restored ${fileName}`, { previousKeptAs: keptAs });
  }
}
