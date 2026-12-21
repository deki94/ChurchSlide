import type {
  Command,
  DispatchResult,
  LiveState,
  MediaAsset,
  MediaProbe,
  OutputAdjustment,
  Folder,
  Playlist,
  PlaylistSummary,
  Song,
  SongSummary,
  Theme,
  OutputRole,
} from '@churchslide/core';

/** IPC channel names. The only contract between windows and the main process. */
export const IpcChannel = {
  dispatch: 'churchslide:dispatch',
  getState: 'churchslide:get-state',
  state: 'churchslide:state',
  benchmarkInfo: 'churchslide:benchmark-info',
  benchmarkChooseVideo: 'churchslide:benchmark-choose-video',
  benchmarkStats: 'churchslide:benchmark-stats',
  benchmarkReport: 'churchslide:benchmark-report',
  outputsGet: 'churchslide:outputs-get',
  outputsUpdate: 'churchslide:outputs-update',
  outputsIdentify: 'churchslide:outputs-identify',
  outputsChanged: 'churchslide:outputs-changed',
  outputWindowGetConfig: 'churchslide:output-window-get-config',
  outputWindowConfig: 'churchslide:output-window-config',
  logoChoose: 'churchslide:logo-choose',
  logoClear: 'churchslide:logo-clear',
  diagnosticsCopy: 'churchslide:diagnostics-copy',
  startupGet: 'churchslide:startup-get',
  startupChanged: 'churchslide:startup-changed',
  recoveryResume: 'churchslide:recovery-resume',
  recoveryDismiss: 'churchslide:recovery-dismiss',
  warningDismiss: 'churchslide:warning-dismiss',
  backupsList: 'churchslide:backups-list',
  backupsCreate: 'churchslide:backups-create',
  backupsRestore: 'churchslide:backups-restore',
  songsSearch: 'churchslide:songs-search',
  songsGet: 'churchslide:songs-get',
  songsCreate: 'churchslide:songs-create',
  songsSave: 'churchslide:songs-save',
  songsDelete: 'churchslide:songs-delete',
  songsAddSamples: 'churchslide:songs-add-samples',
  mediaList: 'churchslide:media-list',
  mediaImport: 'churchslide:media-import',
  mediaProbe: 'churchslide:media-probe',
  mediaRemove: 'churchslide:media-remove',
  playlistsList: 'churchslide:playlists-list',
  playlistsGet: 'churchslide:playlists-get',
  playlistsCreate: 'churchslide:playlists-create',
  playlistsSave: 'churchslide:playlists-save',
  playlistsDelete: 'churchslide:playlists-delete',
  playlistsMove: 'churchslide:playlists-move',
  foldersList: 'churchslide:folders-list',
  foldersCreate: 'churchslide:folders-create',
  foldersRename: 'churchslide:folders-rename',
  foldersMove: 'churchslide:folders-move',
  foldersDelete: 'churchslide:folders-delete',
  themesList: 'churchslide:themes-list',
  themesCreate: 'churchslide:themes-create',
  themesSave: 'churchslide:themes-save',
  themesDelete: 'churchslide:themes-delete',
  themesSetDefault: 'churchslide:themes-set-default',
} as const;

/** One automatic or manual backup of the library. */
export interface BackupInfo {
  fileName: string;
  /** ISO time. */
  createdAt: string;
  reason: string;
  sizeBytes: number;
}

/** What was on screen when the app last closed without shutting down properly. */
export interface RecoveryOffer {
  /** ISO time of the last save. */
  savedAt: string;
  /** Title of the live song, if any. */
  itemTitle: string | null;
  slideText: string | null;
  background: 'color' | 'video' | 'image' | null;
  screenMode: 'normal' | 'black' | 'logo';
}

/** Things the operator should see after start: a resume offer and non-blocking warnings. */
export interface StartupInfo {
  recovery: RecoveryOffer | null;
  warnings: string[];
}

/** Status of one output as shown in the control window. */
export interface OutputStatusInfo {
  id: string;
  name: string;
  role: OutputRole;
  enabled: boolean;
  /**
   * ok: fullscreen on its display · no-display: its display is not connected ·
   * disabled: switched off · restarting: recovering after a crash.
   */
  status: 'ok' | 'no-display' | 'disabled' | 'restarting';
  /** True when shown as a small window instead of fullscreen (development fallback). */
  windowed: boolean;
  display: { id: number; label: string; width: number; height: number; scaleFactor: number } | null;
  adjustment: OutputAdjustment;
  /** Displays can only be changed for saved outputs (not in benchmark mode). */
  configurable: boolean;
}

export interface DisplayDescription {
  id: number;
  label: string;
  /** Physical pixels. */
  width: number;
  height: number;
  scaleFactor: number;
  isControl: boolean;
}

export interface OutputsSnapshot {
  outputs: OutputStatusInfo[];
  displays: DisplayDescription[];
}

/** Changes the operator can make to an output. `displayId: null` = choose automatically. */
export interface OutputPatch {
  enabled?: boolean;
  adjustment?: Partial<OutputAdjustment>;
  displayId?: number | null;
}

export type UpdateResult = { ok: true } | { ok: false; error: string };

export interface MediaImportSummary {
  added: number;
  alreadyThere: number;
  failed: { fileName: string; error: string }[];
}

export type ThemeUse = 'song' | 'text';

export type FolderResult = { ok: true; folder: Folder } | { ok: false; error: string };

export type SavePlaylistResult =
  { ok: true; playlist: Playlist } | { ok: false; error: string; conflict?: boolean };

export interface ThemesSnapshot {
  themes: Theme[];
  defaults: Record<ThemeUse, string | null>;
}

export type SaveThemeResult =
  { ok: true; theme: Theme } | { ok: false; error: string; conflict?: boolean };

/** `conflict`: the song was changed elsewhere; reload it. */
export type SaveSongResult =
  { ok: true; song: Song } | { ok: false; error: string; conflict?: boolean };

/** Per-window configuration pushed to an output window. */
export interface OutputWindowConfig {
  outputId: string;
  name: string;
  /** Only the `main` output plays the sound of a video in front. */
  role: OutputRole;
  adjustment: OutputAdjustment;
  /** Show the output's name in large letters (Identify button). */
  identify: boolean;
}

/** Per-output measurements reported by an output window in benchmark mode. */
export interface OutputFrameStats {
  /** Rendered frames per second over the last interval (requestAnimationFrame). */
  fps: number;
  /** Cumulative counters from HTMLVideoElement.getVideoPlaybackQuality(). */
  videoFramesTotal: number;
  videoFramesDropped: number;
  videoState: 'none' | 'playing' | 'paused' | 'error';
}

export interface BenchmarkReportRow extends OutputFrameStats {
  outputId: string;
  /** Working set of the output's renderer process. */
  memoryMb: number | null;
}

export interface BenchmarkReport {
  elapsedSeconds: number;
  rows: BenchmarkReportRow[];
  mainMemoryMb: number | null;
}

export interface BenchmarkInfo {
  enabled: boolean;
  outputCount: number;
  textIntervalSeconds: number;
  csvPath: string | null;
  /** Chromium GPU feature status, e.g. { video_decode: 'enabled' }. */
  gpuFeatures: Record<string, string>;
}

/** API exposed to renderer windows by the preload script as `window.churchslide`. */
export interface ChurchSlideApi {
  dispatch(command: Command): Promise<DispatchResult>;
  getState(): Promise<LiveState>;
  /** Subscribes to live state pushes. Returns an unsubscribe function. */
  onState(listener: (state: LiveState) => void): () => void;

  /** Output configuration (control window). */
  outputs: {
    get(): Promise<OutputsSnapshot>;
    update(outputId: string, patch: OutputPatch): Promise<UpdateResult>;
    /** Shows each output's name on its screen for a few seconds. */
    identify(): Promise<void>;
    onChanged(listener: (snapshot: OutputsSnapshot) => void): () => void;
  };

  /** Used by output windows. */
  outputWindow: {
    getConfig(): Promise<OutputWindowConfig | null>;
    onConfig(listener: (config: OutputWindowConfig) => void): () => void;
  };

  logo: {
    /** Opens a file dialog; the chosen image is remembered and used by the Logo action. */
    choose(): Promise<boolean>;
    clear(): Promise<void>;
  };

  diagnostics: {
    /** Copies a diagnostics report (versions, displays, outputs, recent log) to the clipboard. */
    copy(): Promise<void>;
  };

  /** Resume offer after an unclean exit and startup warnings (R-REL-5). */
  startup: {
    get(): Promise<StartupInfo>;
    onChanged(listener: (info: StartupInfo) => void): () => void;
    resume(): Promise<UpdateResult>;
    dismiss(): Promise<void>;
    dismissWarning(index: number): Promise<void>;
  };

  /** Song library (R-SONG-1..3). */
  songs: {
    /** Empty query lists all songs. */
    search(query: string): Promise<SongSummary[]>;
    get(id: string): Promise<Song | null>;
    /** New song; pasted lyrics (`[Verse 1]`, empty line = new slide) fill it in. */
    create(title: string, lyrics?: string): Promise<SaveSongResult>;
    /** Saves an edited song. `song.rev` must be the rev it was loaded with. */
    save(song: Song): Promise<SaveSongResult>;
    /** Moves the song to the trash. */
    delete(id: string): Promise<UpdateResult>;
    /** Development only: adds a few public-domain songs. Returns how many were added. */
    addSamples(): Promise<number>;
  };

  /** Media library (R-MEDIA-1/2). */
  media: {
    list(): Promise<MediaAsset[]>;
    /** Opens a file dialog and copies the chosen files into the library. */
    import(): Promise<MediaImportSummary>;
    /** Reports what loading the file showed (size, duration, preview picture). */
    probe(mediaId: string, probe: MediaProbe): Promise<void>;
    remove(mediaId: string): Promise<UpdateResult>;
  };

  /** Service orders (R-PL-1/2). */
  playlists: {
    list(): Promise<PlaylistSummary[]>;
    get(id: string): Promise<Playlist | null>;
    create(
      name: string,
      date: string | null,
      folderId?: string | null,
    ): Promise<SavePlaylistResult>;
    /** `playlist.rev` must be the rev it was loaded with. */
    save(playlist: Playlist): Promise<SavePlaylistResult>;
    delete(id: string): Promise<UpdateResult>;
    /** Moves a service that is not open into a folder (null = top level). */
    move(id: string, folderId: string | null): Promise<UpdateResult>;
  };

  /** Folders of the service list. */
  folders: {
    list(): Promise<Folder[]>;
    create(name: string, parentId: string | null): Promise<FolderResult>;
    rename(id: string, name: string): Promise<UpdateResult>;
    move(id: string, parentId: string | null): Promise<UpdateResult>;
    /** Only empty folders can be deleted, so nothing is lost by accident. */
    delete(id: string): Promise<UpdateResult>;
  };

  /** Themes (R-THEME-1/2). */
  themes: {
    list(): Promise<ThemesSnapshot>;
    /** New theme, copied from `fromId` (or the built-in look). */
    create(fromId: string | null): Promise<SaveThemeResult>;
    save(theme: Theme): Promise<SaveThemeResult>;
    delete(id: string): Promise<UpdateResult>;
    setDefault(use: ThemeUse, id: string): Promise<UpdateResult>;
  };

  /** Library backups (R-REL-3). */
  backups: {
    list(): Promise<BackupInfo[]>;
    create(): Promise<UpdateResult>;
    /** Asks for confirmation, restores and restarts the app. */
    restore(fileName: string): Promise<UpdateResult>;
  };

  /** Benchmark mode (ROADMAP 0.3, dev tooling). */
  benchmark: {
    info(): Promise<BenchmarkInfo>;
    /** Opens a file dialog; sets the chosen video as background on all outputs. */
    chooseVideo(): Promise<boolean>;
    reportStats(stats: OutputFrameStats): void;
    onReport(listener: (report: BenchmarkReport) => void): () => void;
  };
}
