import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { Command, LiveState, MediaProbe, Playlist, Song, Theme } from '@churchslide/core';
import {
  IpcChannel,
  type BenchmarkReport,
  type ChurchSlideApi,
  type OutputFrameStats,
  type OutputPatch,
  type OutputsSnapshot,
  type OutputWindowConfig,
  type StartupInfo,
  type ThemeUse,
} from '../shared/ipc';

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, payload: T) => listener(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

// Minimal, typed bridge. Renderers never get direct access to ipcRenderer or Node.
const api: ChurchSlideApi = {
  dispatch: (command: Command) => ipcRenderer.invoke(IpcChannel.dispatch, command),
  getState: () => ipcRenderer.invoke(IpcChannel.getState),
  onState: (listener) => subscribe<LiveState>(IpcChannel.state, listener),
  outputs: {
    get: () => ipcRenderer.invoke(IpcChannel.outputsGet),
    update: (outputId: string, patch: OutputPatch) =>
      ipcRenderer.invoke(IpcChannel.outputsUpdate, outputId, patch),
    identify: () => ipcRenderer.invoke(IpcChannel.outputsIdentify),
    onChanged: (listener) => subscribe<OutputsSnapshot>(IpcChannel.outputsChanged, listener),
  },
  outputWindow: {
    getConfig: () => ipcRenderer.invoke(IpcChannel.outputWindowGetConfig),
    onConfig: (listener) => subscribe<OutputWindowConfig>(IpcChannel.outputWindowConfig, listener),
  },
  logo: {
    choose: () => ipcRenderer.invoke(IpcChannel.logoChoose),
    clear: () => ipcRenderer.invoke(IpcChannel.logoClear),
  },
  diagnostics: {
    copy: () => ipcRenderer.invoke(IpcChannel.diagnosticsCopy),
  },
  startup: {
    get: () => ipcRenderer.invoke(IpcChannel.startupGet),
    onChanged: (listener) => subscribe<StartupInfo>(IpcChannel.startupChanged, listener),
    resume: () => ipcRenderer.invoke(IpcChannel.recoveryResume),
    dismiss: () => ipcRenderer.invoke(IpcChannel.recoveryDismiss),
    dismissWarning: (index: number) => ipcRenderer.invoke(IpcChannel.warningDismiss, index),
  },
  songs: {
    search: (query: string) => ipcRenderer.invoke(IpcChannel.songsSearch, query),
    get: (id: string) => ipcRenderer.invoke(IpcChannel.songsGet, id),
    create: (title: string, lyrics?: string) =>
      ipcRenderer.invoke(IpcChannel.songsCreate, title, lyrics ?? ''),
    save: (song: Song) => ipcRenderer.invoke(IpcChannel.songsSave, song),
    delete: (id: string) => ipcRenderer.invoke(IpcChannel.songsDelete, id),
    addSamples: () => ipcRenderer.invoke(IpcChannel.songsAddSamples),
  },
  media: {
    list: () => ipcRenderer.invoke(IpcChannel.mediaList),
    import: () => ipcRenderer.invoke(IpcChannel.mediaImport),
    probe: (mediaId: string, probe: MediaProbe) =>
      ipcRenderer.invoke(IpcChannel.mediaProbe, mediaId, probe),
    remove: (mediaId: string) => ipcRenderer.invoke(IpcChannel.mediaRemove, mediaId),
  },
  playlists: {
    list: () => ipcRenderer.invoke(IpcChannel.playlistsList),
    get: (id: string) => ipcRenderer.invoke(IpcChannel.playlistsGet, id),
    create: (name: string, date: string | null, folderId?: string | null) =>
      ipcRenderer.invoke(IpcChannel.playlistsCreate, name, date, folderId ?? null),
    save: (playlist: Playlist) => ipcRenderer.invoke(IpcChannel.playlistsSave, playlist),
    delete: (id: string) => ipcRenderer.invoke(IpcChannel.playlistsDelete, id),
    move: (id: string, folderId: string | null) =>
      ipcRenderer.invoke(IpcChannel.playlistsMove, id, folderId),
  },
  folders: {
    list: () => ipcRenderer.invoke(IpcChannel.foldersList),
    create: (name: string, parentId: string | null) =>
      ipcRenderer.invoke(IpcChannel.foldersCreate, name, parentId),
    rename: (id: string, name: string) => ipcRenderer.invoke(IpcChannel.foldersRename, id, name),
    move: (id: string, parentId: string | null) =>
      ipcRenderer.invoke(IpcChannel.foldersMove, id, parentId),
    delete: (id: string) => ipcRenderer.invoke(IpcChannel.foldersDelete, id),
  },
  themes: {
    list: () => ipcRenderer.invoke(IpcChannel.themesList),
    create: (fromId: string | null) => ipcRenderer.invoke(IpcChannel.themesCreate, fromId),
    save: (theme: Theme) => ipcRenderer.invoke(IpcChannel.themesSave, theme),
    delete: (id: string) => ipcRenderer.invoke(IpcChannel.themesDelete, id),
    setDefault: (use: ThemeUse, id: string) =>
      ipcRenderer.invoke(IpcChannel.themesSetDefault, use, id),
  },
  backups: {
    list: () => ipcRenderer.invoke(IpcChannel.backupsList),
    create: () => ipcRenderer.invoke(IpcChannel.backupsCreate),
    restore: (fileName: string) => ipcRenderer.invoke(IpcChannel.backupsRestore, fileName),
  },
  benchmark: {
    info: () => ipcRenderer.invoke(IpcChannel.benchmarkInfo),
    chooseVideo: () => ipcRenderer.invoke(IpcChannel.benchmarkChooseVideo),
    reportStats: (stats: OutputFrameStats) => ipcRenderer.send(IpcChannel.benchmarkStats, stats),
    onReport: (listener) => subscribe<BenchmarkReport>(IpcChannel.benchmarkReport, listener),
  },
};

contextBridge.exposeInMainWorld('churchslide', api);
