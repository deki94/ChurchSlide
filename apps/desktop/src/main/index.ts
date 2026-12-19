import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, screen, shell, type WebContents } from 'electron';
import { Engine, type LiveState } from '@churchslide/core';
import { IpcChannel } from '../shared/ipc';
import { registerBenchmarkIpc } from './benchmark';
import { parseBenchmarkArgs } from './benchmark-config';
import { planOutputWindows, type OutputWindowPlan } from './display-selection';
import { handleMediaProtocol, registerMediaSchemePrivileges } from './media-protocol';

const benchmark = parseBenchmarkArgs(process.argv);

const engine = new Engine({
  onCommand: ({ source, command }) => {
    if (source !== 'automation') console.info(`[command] ${source} ${command.type}`);
  },
  onListenerError: (error) => console.error('[engine] state listener failed', error),
});

let controlWindow: BrowserWindow | null = null;
/** Output windows by output id ("output-1", ...). */
const outputWindows = new Map<string, BrowserWindow>();

const preloadPath = join(import.meta.dirname, '../preload/index.cjs');

function loadPage(
  window: BrowserWindow,
  page: 'control' | 'output',
  query: Record<string, string>,
): void {
  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  if (!app.isPackaged && devServerUrl) {
    void window.loadURL(`${devServerUrl}/${page}.html?${new URLSearchParams(query).toString()}`);
  } else {
    void window.loadFile(join(import.meta.dirname, `../renderer/${page}.html`), { query });
  }
}

/** Shared hardening for every window: no navigation, no popups. */
function harden(window: BrowserWindow): void {
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event) => event.preventDefault());
}

const secureWebPreferences = {
  preload: preloadPath,
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  // Output windows must keep rendering at full speed when not focused or covered.
  backgroundThrottling: false,
} as const;

const benchmarkQuery = (): Record<string, string> => (benchmark.enabled ? { benchmark: '1' } : {});

function createControlWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'ChurchSlide',
    backgroundColor: '#1e1e1e',
    show: false,
    webPreferences: secureWebPreferences,
  });
  window.removeMenu();
  harden(window);
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => {
    controlWindow = null;
    app.quit();
  });
  loadPage(window, 'control', benchmarkQuery());
  return window;
}

function createOutputWindow(outputId: string, plan: OutputWindowPlan): BrowserWindow {
  // On an external display: borderless fullscreen.
  // Otherwise (e.g. laptop only): a normal window that never hides the control UI.
  const window =
    plan.kind === 'fullscreen'
      ? new BrowserWindow({
          ...plan.display.bounds,
          frame: false,
          fullscreen: true,
          skipTaskbar: true,
          backgroundColor: '#000000',
          show: false,
          webPreferences: secureWebPreferences,
        })
      : new BrowserWindow({
          ...plan.bounds,
          title: `Output ${outputId}`,
          backgroundColor: '#000000',
          show: false,
          webPreferences: secureWebPreferences,
        });
  window.removeMenu();
  harden(window);
  window.once('ready-to-show', () => window.showInactive());
  window.on('closed', () => {
    outputWindows.delete(outputId);
  });
  loadPage(window, 'output', { outputId, ...benchmarkQuery() });
  return window;
}

function createOutputWindows(control: BrowserWindow): void {
  const controlDisplay = screen.getDisplayMatching(control.getBounds());
  const plans = planOutputWindows(
    screen.getAllDisplays(),
    controlDisplay.id,
    benchmark.outputCount,
  );
  plans.forEach((plan, index) => {
    const outputId = `output-${index + 1}`;
    outputWindows.set(outputId, createOutputWindow(outputId, plan));
  });
}

function broadcast(state: LiveState): void {
  for (const window of [controlWindow, ...outputWindows.values()]) {
    if (window && !window.isDestroyed()) {
      window.webContents.send(IpcChannel.state, state);
    }
  }
}

function outputIdFor(sender: WebContents): string | undefined {
  for (const [outputId, window] of outputWindows) {
    if (!window.isDestroyed() && window.webContents === sender) return outputId;
  }
  return undefined;
}

function isKnownSender(sender: WebContents): boolean {
  return sender === controlWindow?.webContents || outputIdFor(sender) !== undefined;
}

function registerIpc(): void {
  ipcMain.handle(IpcChannel.dispatch, (event, command: unknown) => {
    // Only the control window may change live state.
    if (event.sender !== controlWindow?.webContents) {
      return { ok: false, error: 'Commands are only accepted from the control window.' };
    }
    return engine.dispatch(command, 'control-ui');
  });
  ipcMain.handle(IpcChannel.getState, (event) => {
    if (!isKnownSender(event.sender)) throw new Error('Unknown sender');
    return engine.getState();
  });
  registerBenchmarkIpc(benchmark, engine, {
    control: () => controlWindow,
    outputs: () => outputWindows,
    outputIdFor: (event) => outputIdFor(event.sender),
  });
  engine.subscribe(broadcast);
}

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
    controlWindow = createControlWindow();
    createOutputWindows(controlWindow);
  });

  app.on('window-all-closed', () => app.quit());
}
