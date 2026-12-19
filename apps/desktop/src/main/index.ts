import { join } from 'node:path';
import { app, BrowserWindow, clipboard, dialog, ipcMain, shell, type WebContents } from 'electron';
import { z } from 'zod';
import {
  DEFAULT_OUTPUT_ADJUSTMENT,
  Engine,
  OutputAdjustmentSchema,
  type AppSettings,
  type OutputConfig,
} from '@churchslide/core';
import { IpcChannel, type OutputsSnapshot, type UpdateResult } from '../shared/ipc';
import { registerBenchmarkIpc } from './benchmark';
import { parseBenchmarkArgs } from './benchmark-config';
import { buildDiagnosticsReport } from './diagnostics';
import { SUPPORTED_IMAGE_EXTENSIONS } from './http-range';
import { createLogger } from './logger';
import {
  handleMediaProtocol,
  registerMediaFile,
  registerMediaSchemePrivileges,
} from './media-protocol';
import { loadPage, OutputManager } from './output-manager';
import { loadSettings, saveSettings } from './settings-store';

const benchmark = parseBenchmarkArgs(process.argv);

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
  } else if (event.type === 'command.rejected') {
    log.warn('command', `rejected from ${event.source}`, { error: event.error });
  }
});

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

const pageQuery: Record<string, string> = benchmark.enabled ? { benchmark: '1' } : {};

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

function createControlWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1000,
    minHeight: 640,
    title: 'ChurchSlide',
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

  registerBenchmarkIpc(benchmark, engine, {
    control: () => controlWindow,
    outputs: () => outputs.windows(),
    outputIdFor: (event) => outputs.outputIdFor(event.sender),
  });

  engine.subscribe((state) => {
    sendToControl(IpcChannel.state, state);
    outputs.broadcastState(state);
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

  void app.whenReady().then(() => {
    handleMediaProtocol();
    if (settings.logoPath) applyLogo(settings.logoPath);
    controlWindow = createControlWindow();
    outputs.start(controlWindow);
  });

  app.on('before-quit', () => {
    log.info('app', 'quitting');
    outputs.dispose();
  });
  app.on('window-all-closed', () => app.quit());
}
