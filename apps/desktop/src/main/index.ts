import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { app, BrowserWindow, clipboard, dialog, ipcMain, shell, type WebContents } from 'electron';
import { z } from 'zod';
import {
  commandsFromSnapshot,
  canMoveFolder,
  createFolder,
  createPlaylist,
  createSongFromText,
  MediaProbeSchema,
  PlaylistSchema,
  DEFAULT_SLIDE_STYLE,
  DEFAULT_TRANSITION,
  newEntityBase,
  SongSchema,
  ThemeSchema,
  touchEntity,
  DEFAULT_OUTPUT_ADJUSTMENT,
  Engine,
  OutputAdjustmentSchema,
  type AppSettings,
  type OutputConfig,
  type RecoverySnapshot,
} from '@churchslide/core';
import {
  IpcChannel,
  type OutputsSnapshot,
  type MediaImportSummary,
  type FolderResult,
  type SavePlaylistResult,
  type SaveSongResult,
  type SaveThemeResult,
  type ThemesSnapshot,
  type StartupInfo,
  type UpdateResult,
} from '../shared/ipc';
import { registerBenchmarkIpc } from './benchmark';
import { parseBenchmarkArgs } from './benchmark-config';
import { buildDiagnosticsReport } from './diagnostics';
import { SUPPORTED_IMAGE_EXTENSIONS, SUPPORTED_VIDEO_EXTENSIONS } from './http-range';
import { LibraryService } from './library-service';
import { MediaService } from './media-service';
import { createLogger } from './logger';
import {
  handleMediaProtocol,
  pathForMediaId,
  registerMediaFile,
  registerMediaSchemePrivileges,
  setLibraryMediaResolver,
} from './media-protocol';
import { loadPage, OutputManager } from './output-manager';
import { RecoveryStore } from './recovery-store';
import { sampleSongs } from './sample-songs';
import { PlaylistConflictError, SongConflictError, ThemeConflictError } from '@churchslide/storage';
import { loadSettings, saveSettings } from './settings-store';

const benchmark = parseBenchmarkArgs(process.argv);

// Videos in front start with sound on the main output without a click in that window (6.3).
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Separate data folder for automated tests (never set in normal use).
const userDataOverride = process.env['CHURCHSLIDE_USER_DATA_DIR'];
if (userDataOverride) app.setPath('userData', userDataOverride);
const userData = app.getPath('userData');
const log = createLogger({ dir: join(userData, 'logs'), console: !app.isPackaged });

process.on('uncaughtException', (error) => log.error('process', 'uncaught exception', error));
process.on('unhandledRejection', (reason) => log.error('process', 'unhandled rejection', reason));
app.on('child-process-gone', (_event, details) =>
  log.error('process', 'child process gone', details),
);

log.info('app', `starting ChurchSlide ${app.getVersion()}`, {
  electron: process.versions.electron,
  packaged: app.isPackaged,
  benchmark: benchmark.enabled,
});

// --- Settings -----------------------------------------------------------------

const settingsPath = join(userData, 'settings.json');
const loaded = loadSettings(settingsPath);
if (loaded.problem) log.warn('settings', loaded.problem);
let settings: AppSettings = loaded.settings;

function updateSettings(next: AppSettings): void {
  settings = next;
  try {
    saveSettings(settingsPath, next);
  } catch (error) {
    log.error('settings', 'could not save settings', error);
  }
}

/** In benchmark mode outputs are temporary and never saved. */
let benchmarkOutputs: OutputConfig[] = Array.from({ length: benchmark.outputCount }, (_, i) => ({
  id: `output-${i + 1}`,
  name: `Output ${i + 1}`,
  role: 'main' as const,
  enabled: true,
  display: null,
  adjustment: { ...DEFAULT_OUTPUT_ADJUSTMENT },
}));

// --- Engine -------------------------------------------------------------------

const engine = new Engine({
  onListenerError: (error) => log.error('engine', 'listener failed', error),
});
engine.onEvent((event) => {
  if (event.type === 'command.accepted' && event.source !== 'automation') {
    log.info('command', `${event.source} ${event.command.type}`, event.command);
    // The operator started a new show instead of resuming.
    if (pendingRecovery) queueMicrotask(settleRecovery);
  } else if (event.type === 'command.rejected') {
    log.warn('command', `rejected from ${event.source}`, { error: event.error });
  }
});

// --- Crash recovery (R-REL-5) and library (R-REL-3) ---------------------------

const recovery = new RecoveryStore(join(userData, 'recovery.json'), pathForMediaId, log);
/** Left by an unclean exit; kept on disk until the operator resumes or dismisses it. */
let pendingRecovery: RecoverySnapshot | null = benchmark.enabled ? null : recovery.readPending();
if (pendingRecovery) log.warn('recovery', 'previous session did not exit cleanly');

let library: LibraryService | null = null;
const mediaService = new MediaService(userData, () => library?.media ?? null, log);
setLibraryMediaResolver(
  (id) => mediaService.pathFor(id),
  (id) => mediaService.thumbnailPathFor(id),
);
const startupWarnings: string[] = [];

function startupInfo(): StartupInfo {
  return {
    recovery: pendingRecovery && {
      savedAt: pendingRecovery.savedAt,
      itemTitle: pendingRecovery.presentation?.source.title ?? null,
      slideText: pendingRecovery.slideText,
      background: pendingRecovery.background?.kind ?? null,
      screenMode: pendingRecovery.screenMode,
    },
    warnings: [...startupWarnings],
  };
}

/** Ends the resume offer; from now on the current live state is what gets saved. */
function settleRecovery(): void {
  if (!pendingRecovery) return;
  pendingRecovery = null;
  recovery.update(engine.getState());
  sendToControl(IpcChannel.startupChanged, startupInfo());
}

function resumeRecovery(): UpdateResult {
  const snapshot = pendingRecovery;
  if (!snapshot) return { ok: false, error: 'There is nothing to resume.' };
  for (const command of commandsFromSnapshot(snapshot, registerMediaFile)) {
    const result = engine.dispatch(command, 'automation');
    if (!result.ok) log.warn('recovery', 'could not restore part of the screen', result);
  }
  log.info('recovery', 'resumed previous session');
  settleRecovery();
  return { ok: true };
}

let shutdownDone = false;
/** Clean shutdown: no resume offer next time, final library backup. */
async function shutdown(): Promise<void> {
  if (shutdownDone) return;
  shutdownDone = true;
  outputs.dispose();
  if (!pendingRecovery) recovery.markCleanExit();
  await library?.close();
}

function applyLogo(path: string | null): void {
  engine.dispatch(
    { type: 'logo.set', mediaId: path ? registerMediaFile(path) : null },
    'automation',
  );
}

// --- Windows ------------------------------------------------------------------

let controlWindow: BrowserWindow | null = null;

const webPreferences = {
  preload: join(import.meta.dirname, '../preload/index.cjs'),
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  // Output windows must keep rendering at full speed when not focused or covered.
  backgroundThrottling: false,
} as const;

const pageQuery: Record<string, string> = {
  ...(benchmark.enabled ? { benchmark: '1' } : {}),
  // Development helpers (e.g. sample songs) are shown only when not packaged.
  ...(app.isPackaged ? {} : { dev: '1' }),
};

function sendToControl(channel: string, payload: unknown): void {
  if (controlWindow && !controlWindow.isDestroyed())
    controlWindow.webContents.send(channel, payload);
}

const outputs = new OutputManager({
  logger: log,
  webPreferences,
  query: pageQuery,
  windowedFallback: benchmark.enabled || !app.isPackaged,
  configurable: !benchmark.enabled,
  getOutputs: () => (benchmark.enabled ? benchmarkOutputs : settings.outputs),
  saveOutputs: (next) => {
    if (benchmark.enabled) benchmarkOutputs = next;
    else updateSettings({ ...settings, outputs: next });
  },
  onChanged: (snapshot: OutputsSnapshot) => sendToControl(IpcChannel.outputsChanged, snapshot),
});

/** App icon for the control window (taskbar); missing file means the default Electron icon, never a crash. */
function appIconPath(): string | undefined {
  const file = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const path = join(app.getAppPath(), 'resources', file);
  return existsSync(path) ? path : undefined;
}

function createControlWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1000,
    minHeight: 640,
    title: 'ChurchSlide',
    icon: appIconPath(),
    backgroundColor: '#1e1e1e',
    show: false,
    webPreferences,
  });
  window.removeMenu();
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('render-process-gone', (_event, details) => {
    // The control window is just a view: reload it, live output keeps running.
    log.error('control', 'control renderer gone, reloading', details);
    if (!window.isDestroyed()) loadPage(window, 'control', pageQuery);
  });
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => {
    controlWindow = null;
    app.quit();
  });
  loadPage(window, 'control', pageQuery);
  return window;
}

// --- IPC ----------------------------------------------------------------------

const isControl = (sender: WebContents) => sender === controlWindow?.webContents;
const isKnownSender = (sender: WebContents) =>
  isControl(sender) || outputs.outputIdFor(sender) !== undefined;

const OutputPatchSchema = z.object({
  enabled: z.boolean().optional(),
  adjustment: OutputAdjustmentSchema.partial().optional(),
  displayId: z.number().int().nullable().optional(),
});

function registerIpc(): void {
  ipcMain.handle(IpcChannel.dispatch, (event, command: unknown) => {
    // Only the control window may change live state.
    if (!isControl(event.sender)) {
      return { ok: false, error: 'Commands are only accepted from the control window.' };
    }
    return engine.dispatch(command, 'control-ui');
  });
  ipcMain.handle(IpcChannel.getState, (event) => {
    if (!isKnownSender(event.sender)) throw new Error('Unknown sender');
    return engine.getState();
  });

  ipcMain.handle(IpcChannel.outputsGet, (event) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return outputs.snapshot();
  });
  ipcMain.handle(
    IpcChannel.outputsUpdate,
    (event, outputId: unknown, patch: unknown): UpdateResult => {
      if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
      const parsed = OutputPatchSchema.safeParse(patch);
      if (typeof outputId !== 'string' || !parsed.success)
        return { ok: false, error: 'Invalid change' };
      return outputs.update(outputId, parsed.data);
    },
  );
  ipcMain.handle(IpcChannel.outputsIdentify, (event) => {
    if (isControl(event.sender)) outputs.identify();
  });
  ipcMain.handle(IpcChannel.outputWindowGetConfig, (event) => {
    const outputId = outputs.outputIdFor(event.sender);
    return outputId ? outputs.windowConfig(outputId) : null;
  });

  ipcMain.handle(IpcChannel.logoChoose, async (event) => {
    if (!isControl(event.sender) || !controlWindow) return false;
    const result = await dialog.showOpenDialog(controlWindow, {
      title: 'Choose a logo image',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: SUPPORTED_IMAGE_EXTENSIONS }],
    });
    const path = result.filePaths[0];
    if (result.canceled || !path) return false;
    updateSettings({ ...settings, logoPath: path });
    applyLogo(path);
    log.info('logo', 'logo set', { path });
    return true;
  });
  ipcMain.handle(IpcChannel.logoClear, (event) => {
    if (!isControl(event.sender)) return;
    updateSettings({ ...settings, logoPath: null });
    applyLogo(null);
  });

  ipcMain.handle(IpcChannel.diagnosticsCopy, (event) => {
    if (!isControl(event.sender)) return;
    const state = engine.getState();
    const report = buildDiagnosticsReport({
      appVersion: app.getVersion(),
      versions: process.versions,
      gpuFeatures: { ...(app.getGPUFeatureStatus() as unknown as Record<string, string>) },
      outputs: outputs.snapshot(),
      liveSummary: {
        revision: state.revision,
        screenMode: state.screenMode,
        background: state.layers.background?.kind ?? null,
        slide: state.layers.slide ? 'text' : null,
        logo: state.logoMediaId !== null,
      },
      logPath: log.filePath,
      logTail: log.tail(200),
      now: new Date(),
    });
    clipboard.writeText(report);
    log.info('diagnostics', 'copied to clipboard');
  });

  ipcMain.handle(IpcChannel.startupGet, (event) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return startupInfo();
  });
  ipcMain.handle(IpcChannel.recoveryResume, (event): UpdateResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    return resumeRecovery();
  });
  ipcMain.handle(IpcChannel.recoveryDismiss, (event) => {
    if (!isControl(event.sender)) return;
    log.info('recovery', 'operator chose to start fresh');
    settleRecovery();
  });
  ipcMain.handle(IpcChannel.warningDismiss, (event, index: unknown) => {
    if (!isControl(event.sender) || typeof index !== 'number') return;
    startupWarnings.splice(index, 1);
    sendToControl(IpcChannel.startupChanged, startupInfo());
  });

  ipcMain.handle(IpcChannel.songsSearch, (event, query: unknown) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return library?.songs?.search(typeof query === 'string' ? query.slice(0, 200) : '') ?? [];
  });
  ipcMain.handle(IpcChannel.songsGet, (event, id: unknown) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return typeof id === 'string' ? (library?.songs?.get(id) ?? null) : null;
  });

  ipcMain.handle(
    IpcChannel.songsCreate,
    (event, title: unknown, lyrics: unknown): SaveSongResult => {
      if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
      const songs = library?.songs;
      if (!songs) return { ok: false, error: 'The song library is not available.' };
      const name = typeof title === 'string' && title.trim() ? title.trim() : 'New song';
      const text = typeof lyrics === 'string' ? lyrics.slice(0, 100_000) : '';
      let song;
      try {
        song = createSongFromText(text, name, new Date());
      } catch (error) {
        log.warn('songs', 'pasted lyrics rejected', error);
        return { ok: false, error: 'These lyrics could not be read. Check for very long lines.' };
      }
      songs.save(song);
      log.info('songs', 'created', { id: song.id });
      return { ok: true, song };
    },
  );
  ipcMain.handle(IpcChannel.songsSave, (event, input: unknown): SaveSongResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    const songs = library?.songs;
    if (!songs) return { ok: false, error: 'The song library is not available.' };
    const parsed = SongSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid song' };
    }
    const next = touchEntity(parsed.data, new Date());
    try {
      songs.save(next, parsed.data.rev);
      return { ok: true, song: next };
    } catch (error) {
      if (error instanceof SongConflictError) {
        return { ok: false, error: error.message, conflict: true };
      }
      log.error('songs', 'save failed', error);
      return { ok: false, error: 'The song could not be saved.' };
    }
  });
  ipcMain.handle(IpcChannel.songsAddSamples, (event): number => {
    const songs = library?.songs;
    if (!isControl(event.sender) || app.isPackaged || !songs) return 0;
    const added = sampleSongs(
      songs.list().map((song) => song.title),
      new Date(),
    );
    for (const song of added) songs.save(song);
    log.info('songs', 'added sample songs', { count: added.length });
    return added.length;
  });
  ipcMain.handle(IpcChannel.songsDelete, (event, id: unknown): UpdateResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    if (typeof id !== 'string' || !library?.songs?.delete(id, new Date())) {
      return { ok: false, error: 'Song not found' };
    }
    log.info('songs', 'deleted', { id });
    return { ok: true };
  });

  ipcMain.handle(IpcChannel.mediaList, (event) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return mediaService.list();
  });
  ipcMain.handle(IpcChannel.mediaImport, async (event): Promise<MediaImportSummary> => {
    const empty: MediaImportSummary = { added: 0, alreadyThere: 0, failed: [] };
    if (!isControl(event.sender) || !controlWindow) return empty;
    const choice = await dialog.showOpenDialog(controlWindow, {
      title: 'Add pictures and videos',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Pictures and videos',
          extensions: [...SUPPORTED_IMAGE_EXTENSIONS, ...SUPPORTED_VIDEO_EXTENSIONS],
        },
      ],
    });
    if (choice.canceled || choice.filePaths.length === 0) return empty;
    const result = await mediaService.importFiles(choice.filePaths, new Date());
    return {
      added: result.imported.length,
      alreadyThere: result.existing.length,
      failed: result.failed,
    };
  });
  ipcMain.handle(IpcChannel.mediaProbe, async (event, mediaId: unknown, probe: unknown) => {
    if (!isControl(event.sender) || typeof mediaId !== 'string') return;
    const parsed = MediaProbeSchema.safeParse(probe);
    if (parsed.success) await mediaService.applyProbe(mediaId, parsed.data, new Date());
  });
  ipcMain.handle(IpcChannel.mediaRemove, (event, mediaId: unknown): UpdateResult => {
    if (!isControl(event.sender) || typeof mediaId !== 'string') {
      return { ok: false, error: 'Unknown sender' };
    }
    return mediaService.remove(mediaId, new Date())
      ? { ok: true }
      : { ok: false, error: 'Not found' };
  });

  ipcMain.handle(IpcChannel.playlistsList, (event) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return library?.playlists?.list() ?? [];
  });
  ipcMain.handle(IpcChannel.playlistsGet, (event, id: unknown) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return typeof id === 'string' ? (library?.playlists?.get(id) ?? null) : null;
  });
  ipcMain.handle(
    IpcChannel.playlistsCreate,
    (event, name: unknown, date: unknown, folderId: unknown): SavePlaylistResult => {
      if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
      const playlists = library?.playlists;
      if (!playlists) return { ok: false, error: 'The library is not available.' };
      const title = typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : 'Service';
      const day = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
      const folder =
        typeof folderId === 'string' && library?.folders?.get(folderId) ? folderId : undefined;
      const playlist = createPlaylist(title, new Date(), day, folder);
      playlists.save(playlist);
      log.info('playlists', 'created', { id: playlist.id });
      return { ok: true, playlist };
    },
  );
  ipcMain.handle(IpcChannel.playlistsSave, (event, input: unknown): SavePlaylistResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    const playlists = library?.playlists;
    if (!playlists) return { ok: false, error: 'The library is not available.' };
    const parsed = PlaylistSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid playlist' };
    }
    const next = touchEntity(parsed.data, new Date());
    try {
      playlists.save(next, parsed.data.rev);
      return { ok: true, playlist: next };
    } catch (error) {
      if (error instanceof PlaylistConflictError) {
        return { ok: false, error: error.message, conflict: true };
      }
      log.error('playlists', 'save failed', error);
      return { ok: false, error: 'The playlist could not be saved.' };
    }
  });
  ipcMain.handle(IpcChannel.playlistsDelete, (event, id: unknown): UpdateResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    if (typeof id !== 'string' || !library?.playlists?.delete(id, new Date())) {
      return { ok: false, error: 'Playlist not found' };
    }
    return { ok: true };
  });

  ipcMain.handle(
    IpcChannel.playlistsMove,
    (event, id: unknown, folderId: unknown): UpdateResult => {
      if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
      const playlists = library?.playlists;
      const playlist = typeof id === 'string' ? playlists?.get(id) : null;
      if (!playlists || !playlist) return { ok: false, error: 'Service not found' };
      const target = typeof folderId === 'string' ? folderId : null;
      if (target && !library?.folders?.get(target)) return { ok: false, error: 'Folder not found' };
      const { folderId: _previous, ...rest } = playlist;
      playlists.save(touchEntity(target ? { ...rest, folderId: target } : rest, new Date()));
      return { ok: true };
    },
  );

  ipcMain.handle(IpcChannel.foldersList, (event) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return library?.folders?.list() ?? [];
  });
  const folderName = (name: unknown): string | null =>
    typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : null;
  ipcMain.handle(
    IpcChannel.foldersCreate,
    (event, name: unknown, parentId: unknown): FolderResult => {
      if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
      const folders = library?.folders;
      if (!folders) return { ok: false, error: 'The library is not available.' };
      const parent = typeof parentId === 'string' && folders.get(parentId) ? parentId : undefined;
      const folder = createFolder(folderName(name) ?? 'New folder', new Date(), parent);
      folders.save(folder);
      return { ok: true, folder };
    },
  );
  ipcMain.handle(IpcChannel.foldersRename, (event, id: unknown, name: unknown): UpdateResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    const folders = library?.folders;
    const folder = typeof id === 'string' ? folders?.get(id) : null;
    const title = folderName(name);
    if (!folders || !folder || !title) return { ok: false, error: 'Folder not found' };
    folders.save({ ...touchEntity(folder, new Date()), name: title });
    return { ok: true };
  });
  ipcMain.handle(IpcChannel.foldersMove, (event, id: unknown, parentId: unknown): UpdateResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    const folders = library?.folders;
    const folder = typeof id === 'string' ? folders?.get(id) : null;
    if (!folders || !folder) return { ok: false, error: 'Folder not found' };
    const target = typeof parentId === 'string' ? parentId : null;
    if (target && !folders.get(target)) return { ok: false, error: 'Folder not found' };
    if (!canMoveFolder(folders.list(), folder.id, target)) {
      return { ok: false, error: 'A folder cannot go inside itself.' };
    }
    const { parentId: _previous, ...rest } = folder;
    folders.save(touchEntity(target ? { ...rest, parentId: target } : rest, new Date()));
    return { ok: true };
  });
  ipcMain.handle(IpcChannel.foldersDelete, (event, id: unknown): UpdateResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    const folders = library?.folders;
    if (!folders || typeof id !== 'string' || !folders.get(id)) {
      return { ok: false, error: 'Folder not found' };
    }
    const hasFolders = folders.list().some((folder) => folder.parentId === id);
    const hasServices = (library?.playlists?.list() ?? []).some((s) => s.folderId === id);
    if (hasFolders || hasServices) {
      return { ok: false, error: 'Move or delete what is inside the folder first.' };
    }
    folders.delete(id, new Date());
    return { ok: true };
  });

  const themesSnapshot = (): ThemesSnapshot => {
    const themes = library?.themes;
    return themes
      ? { themes: themes.list(), defaults: themes.defaults() }
      : { themes: [], defaults: { song: null, text: null } };
  };
  ipcMain.handle(IpcChannel.themesList, (event) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return themesSnapshot();
  });
  ipcMain.handle(IpcChannel.themesCreate, (event, fromId: unknown): SaveThemeResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    const themes = library?.themes;
    if (!themes) return { ok: false, error: 'The library is not available.' };
    const source = typeof fromId === 'string' ? themes.get(fromId) : null;
    const theme = {
      ...newEntityBase(new Date()),
      name: source ? `${source.name} copy` : 'New theme',
      style: source?.style ?? DEFAULT_SLIDE_STYLE,
      transition: source?.transition ?? DEFAULT_TRANSITION,
    };
    themes.save(theme);
    log.info('themes', 'created', { id: theme.id });
    return { ok: true, theme };
  });
  ipcMain.handle(IpcChannel.themesSave, (event, input: unknown): SaveThemeResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    const themes = library?.themes;
    if (!themes) return { ok: false, error: 'The library is not available.' };
    const parsed = ThemeSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid theme' };
    }
    const next = touchEntity(parsed.data, new Date());
    try {
      themes.save(next, parsed.data.rev);
      return { ok: true, theme: next };
    } catch (error) {
      if (error instanceof ThemeConflictError) {
        return { ok: false, error: error.message, conflict: true };
      }
      log.error('themes', 'save failed', error);
      return { ok: false, error: 'The theme could not be saved.' };
    }
  });
  ipcMain.handle(IpcChannel.themesDelete, (event, id: unknown): UpdateResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    const themes = library?.themes;
    if (!themes || typeof id !== 'string') return { ok: false, error: 'Theme not found' };
    return themes.delete(id, new Date());
  });
  ipcMain.handle(IpcChannel.themesSetDefault, (event, use: unknown, id: unknown): UpdateResult => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    const themes = library?.themes;
    if (!themes || (use !== 'song' && use !== 'text') || typeof id !== 'string') {
      return { ok: false, error: 'Invalid choice' };
    }
    try {
      themes.setDefault(use, id);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Theme not found' };
    }
  });

  ipcMain.handle(IpcChannel.backupsList, (event) => {
    if (!isControl(event.sender)) throw new Error('Unknown sender');
    return library?.listBackups() ?? [];
  });
  ipcMain.handle(IpcChannel.backupsCreate, async (event): Promise<UpdateResult> => {
    if (!isControl(event.sender)) return { ok: false, error: 'Unknown sender' };
    if (!library?.database) return { ok: false, error: 'The library is not available.' };
    await library.backup('manual');
    return { ok: true };
  });
  ipcMain.handle(
    IpcChannel.backupsRestore,
    async (event, fileName: unknown): Promise<UpdateResult> => {
      if (!isControl(event.sender) || !controlWindow) return { ok: false, error: 'Unknown sender' };
      if (typeof fileName !== 'string' || !library) return { ok: false, error: 'Invalid backup' };
      const backup = library.listBackups().find((entry) => entry.fileName === fileName);
      if (!backup) return { ok: false, error: 'That backup no longer exists.' };
      const answer = await dialog.showMessageBox(controlWindow, {
        type: 'warning',
        title: 'Restore backup',
        message: `Restore the library from ${new Date(backup.createdAt).toLocaleString()}?`,
        detail:
          'Changes made after this backup will be replaced. A copy of the current library is kept. ChurchSlide will restart.',
        buttons: ['Restore and restart', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
      });
      if (answer.response !== 0) return { ok: false, error: 'Cancelled' };
      try {
        await library.restore(fileName);
      } catch (error) {
        log.error('library', 'restore failed', error);
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
      await shutdown();
      app.relaunch();
      app.exit(0);
      return { ok: true };
    },
  );

  registerBenchmarkIpc(benchmark, engine, {
    control: () => controlWindow,
    outputs: () => outputs.windows(),
    outputIdFor: (event) => outputs.outputIdFor(event.sender),
  });

  engine.subscribe((state) => {
    sendToControl(IpcChannel.state, state);
    outputs.broadcastState(state);
    // While a resume offer is open, keep the old snapshot on disk.
    if (!pendingRecovery && !benchmark.enabled) recovery.update(state);
  });
}

// --- Startup ------------------------------------------------------------------

registerMediaSchemePrivileges();

// One running instance only: a second launch focuses the existing control window.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (controlWindow) {
      if (controlWindow.isMinimized()) controlWindow.restore();
      controlWindow.focus();
    }
  });

  registerIpc();

  void app.whenReady().then(async () => {
    handleMediaProtocol();
    if (settings.logoPath) applyLogo(settings.logoPath);
    if (!benchmark.enabled) {
      library = await LibraryService.open(
        join(userData, 'library.db'),
        join(userData, 'backups'),
        log,
      );
      startupWarnings.push(...library.warnings);
    }
    if (loaded.problem) startupWarnings.push('Settings could not be read; defaults are used.');
    controlWindow = createControlWindow();
    outputs.start(controlWindow);
  });

  app.on('before-quit', (event) => {
    if (shutdownDone) return;
    event.preventDefault();
    log.info('app', 'quitting');
    void shutdown()
      .catch((error: unknown) => log.error('app', 'shutdown failed', error))
      .finally(() => app.quit());
  });
  app.on('window-all-closed', () => app.quit());
}
