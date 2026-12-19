import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, screen, shell, type WebContents } from 'electron';
import { Engine, type LiveState } from '@churchslide/core';
import { IpcChannel } from '../shared/ipc';
import { pickOutputDisplay } from './display-selection';

const engine = new Engine({
  onCommand: ({ source, command }) => console.info(`[command] ${source} ${command.type}`),
  onListenerError: (error) => console.error('[engine] state listener failed', error),
});

let controlWindow: BrowserWindow | null = null;
let outputWindow: BrowserWindow | null = null;

const preloadPath = join(import.meta.dirname, '../preload/index.cjs');

function loadPage(window: BrowserWindow, page: 'control' | 'output'): void {
  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  if (!app.isPackaged && devServerUrl) {
    void window.loadURL(`${devServerUrl}/${page}.html`);
  } else {
    void window.loadFile(join(import.meta.dirname, `../renderer/${page}.html`));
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
} as const;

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
  loadPage(window, 'control');
  return window;
}

function createOutputWindow(): BrowserWindow {
  const control = controlWindow;
  const controlDisplay = control
    ? screen.getDisplayMatching(control.getBounds())
    : screen.getPrimaryDisplay();
  const target = pickOutputDisplay(screen.getAllDisplays(), controlDisplay.id);

  // With a second display: borderless fullscreen there.
  // Without one (e.g. developing on a laptop): a normal window, so it never hides the control UI.
  const window = target
    ? new BrowserWindow({
        x: target.bounds.x,
        y: target.bounds.y,
        width: target.bounds.width,
        height: target.bounds.height,
        frame: false,
        fullscreen: true,
        skipTaskbar: true,
        backgroundColor: '#000000',
        show: false,
        webPreferences: secureWebPreferences,
      })
    : new BrowserWindow({
        width: 960,
        height: 540,
        title: 'Output (no second display found)',
        backgroundColor: '#000000',
        show: false,
        webPreferences: secureWebPreferences,
      });
  window.removeMenu();
  harden(window);
  window.once('ready-to-show', () => window.showInactive());
  window.on('closed', () => {
    outputWindow = null;
  });
  loadPage(window, 'output');
  return window;
}

function broadcast(state: LiveState): void {
  for (const window of [controlWindow, outputWindow]) {
    if (window && !window.isDestroyed()) {
      window.webContents.send(IpcChannel.state, state);
    }
  }
}

function isKnownSender(sender: WebContents): boolean {
  return sender === controlWindow?.webContents || sender === outputWindow?.webContents;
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
  engine.subscribe(broadcast);
}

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

  void app.whenReady().then(() => {
    registerIpc();
    controlWindow = createControlWindow();
    outputWindow = createOutputWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
