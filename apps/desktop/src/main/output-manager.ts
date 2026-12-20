import { join } from 'node:path';
import { app, BrowserWindow, screen, type Display, type WebContents } from 'electron';
import type { LiveState, OutputAdjustment, OutputConfig } from '@churchslide/core';
import {
  IpcChannel,
  type DisplayDescription,
  type OutputPatch,
  type OutputsSnapshot,
  type OutputStatusInfo,
  type OutputWindowConfig,
  type UpdateResult,
} from '../shared/ipc';
import {
  physicalSize,
  planOutputs,
  samePlacement,
  toDisplayMatch,
  type DisplayInfo,
  type OutputPlacement,
  type OutputPlanStatus,
} from './display-selection';
import type { Logger } from './logger';
import { pruneCrashes, restartDelayMs } from './restart-policy';

const IDENTIFY_MS = 4000;
const UNRESPONSIVE_GRACE_MS = 3000;
const DISPLAY_CHANGE_DEBOUNCE_MS = 750;

interface ManagedOutput {
  window: BrowserWindow | null;
  placement: OutputPlacement;
  status: OutputPlanStatus | 'restarting';
  crashes: number[];
  restartTimer: NodeJS.Timeout | null;
  unresponsiveTimer: NodeJS.Timeout | null;
}

export interface OutputManagerOptions {
  logger: Logger;
  webPreferences: Electron.WebPreferences;
  /** Extra query parameters for output pages (e.g. benchmark=1). */
  query: Record<string, string>;
  /** Show outputs without a display as small windows (development, benchmark). */
  windowedFallback: boolean;
  /** Whether output configuration is saved (false in benchmark mode). */
  configurable: boolean;
  getOutputs: () => readonly OutputConfig[];
  saveOutputs: (outputs: OutputConfig[]) => void;
  /** Called whenever output status or configuration changes. */
  onChanged: (snapshot: OutputsSnapshot) => void;
}

function toDisplayInfo(display: Display): DisplayInfo {
  return {
    id: display.id,
    label: display.label || `Display ${display.id}`,
    bounds: { ...display.bounds },
    scaleFactor: display.scaleFactor,
  };
}

export function loadPage(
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

/**
 * Owns the output windows (ARCHITECTURE §3, §6): places them on displays,
 * follows display hot-plug, and recreates crashed or hung windows (R-REL-4).
 */
export class OutputManager {
  private readonly outputs = new Map<string, ManagedOutput>();
  private controlWindow: BrowserWindow | null = null;
  private identifyUntil = 0;
  private displayTimer: NodeJS.Timeout | null = null;
  private disposed = false;

  constructor(private readonly options: OutputManagerOptions) {}

  start(controlWindow: BrowserWindow): void {
    this.controlWindow = controlWindow;
    const onDisplaysChanged = () => this.scheduleReconcile();
    screen.on('display-added', onDisplaysChanged);
    screen.on('display-removed', onDisplaysChanged);
    screen.on('display-metrics-changed', onDisplaysChanged);
    controlWindow.on('moved', onDisplaysChanged);
    this.reconcile();
  }

  dispose(): void {
    this.disposed = true;
    if (this.displayTimer) clearTimeout(this.displayTimer);
    for (const managed of this.outputs.values()) {
      if (managed.restartTimer) clearTimeout(managed.restartTimer);
      if (managed.unresponsiveTimer) clearTimeout(managed.unresponsiveTimer);
    }
  }

  /** Live output windows by output id. */
  windows(): ReadonlyMap<string, BrowserWindow> {
    const result = new Map<string, BrowserWindow>();
    for (const [id, managed] of this.outputs) {
      if (managed.window && !managed.window.isDestroyed()) result.set(id, managed.window);
    }
    return result;
  }

  outputIdFor(sender: WebContents): string | undefined {
    for (const [id, window] of this.windows()) {
      if (window.webContents === sender) return id;
    }
    return undefined;
  }

  broadcastState(state: LiveState): void {
    for (const window of this.windows().values()) window.webContents.send(IpcChannel.state, state);
  }

  windowConfig(outputId: string): OutputWindowConfig | null {
    const config = this.options.getOutputs().find((output) => output.id === outputId);
    if (!config) return null;
    return {
      outputId,
      name: config.name,
      role: config.role,
      adjustment: config.adjustment,
      identify: Date.now() < this.identifyUntil,
    };
  }

  identify(): void {
    this.identifyUntil = Date.now() + IDENTIFY_MS;
    this.pushWindowConfigs();
    setTimeout(() => this.pushWindowConfigs(), IDENTIFY_MS + 50);
  }

  update(outputId: string, patch: OutputPatch): UpdateResult {
    const outputs = this.options.getOutputs().map((output) => ({ ...output }));
    const target = outputs.find((output) => output.id === outputId);
    if (!target) return { ok: false, error: `Unknown output ${outputId}` };

    if (patch.enabled !== undefined) target.enabled = patch.enabled;
    if (patch.adjustment) {
      target.adjustment = { ...target.adjustment, ...patch.adjustment } satisfies OutputAdjustment;
    }
    if (patch.displayId !== undefined) {
      if (!this.options.configurable)
        return { ok: false, error: 'Displays cannot be changed now.' };
      if (patch.displayId === null) {
        target.display = null;
      } else {
        const display = screen.getAllDisplays().find((d) => d.id === patch.displayId);
        if (!display) return { ok: false, error: 'That display is no longer connected.' };
        if (display.id === this.controlDisplayId()) {
          return { ok: false, error: 'This is the screen with the control window.' };
        }
        const match = toDisplayMatch(toDisplayInfo(display));
        target.display = match;
        // One display shows one output: others that pointed at it choose again.
        for (const other of outputs) {
          if (other !== target && JSON.stringify(other.display) === JSON.stringify(match)) {
            other.display = null;
          }
        }
      }
    }

    this.options.saveOutputs(outputs);
    this.options.logger.info('outputs', `updated ${outputId}`, patch);
    this.reconcile();
    this.pushWindowConfigs();
    return { ok: true };
  }

  snapshot(): OutputsSnapshot {
    const displays = screen.getAllDisplays().map(toDisplayInfo);
    const controlId = this.controlDisplayId();
    const outputs: OutputStatusInfo[] = this.options.getOutputs().map((config) => {
      const managed = this.outputs.get(config.id);
      const placement = managed?.placement ?? { kind: 'hidden' };
      const display = placement.kind === 'fullscreen' ? placement.display : null;
      return {
        id: config.id,
        name: config.name,
        role: config.role,
        enabled: config.enabled,
        status: managed?.status ?? 'no-display',
        windowed: placement.kind === 'window',
        display: display
          ? {
              id: display.id,
              label: display.label,
              ...physicalSize(display),
              scaleFactor: display.scaleFactor,
            }
          : null,
        adjustment: config.adjustment,
        configurable: this.options.configurable,
      };
    });
    const describe = (display: DisplayInfo): DisplayDescription => ({
      id: display.id,
      label: display.label,
      ...physicalSize(display),
      scaleFactor: display.scaleFactor,
      isControl: display.id === controlId,
    });
    return { outputs, displays: displays.map(describe) };
  }

  /** Re-plans all outputs and moves/creates/hides windows as needed. */
  reconcile(): void {
    if (this.disposed) return;
    const configs = this.options.getOutputs();
    const plans = planOutputs(
      configs,
      screen.getAllDisplays().map(toDisplayInfo),
      this.controlDisplayId(),
      { windowedFallback: this.options.windowedFallback },
    );

    // Remember displays given to unassigned outputs.
    const assigned = plans.filter((plan) => plan.assigned);
    if (assigned.length > 0 && this.options.configurable) {
      this.options.saveOutputs(
        configs.map((config) => {
          const plan = assigned.find((p) => p.outputId === config.id);
          return plan?.assigned ? { ...config, display: plan.assigned } : config;
        }),
      );
    }

    for (const plan of plans) {
      const managed = this.outputs.get(plan.outputId) ?? {
        window: null,
        placement: { kind: 'hidden' } as OutputPlacement,
        status: plan.status,
        crashes: [],
        restartTimer: null,
        unresponsiveTimer: null,
      };
      this.outputs.set(plan.outputId, managed);

      const hasWindow = managed.window !== null && !managed.window.isDestroyed();
      if (hasWindow && samePlacement(managed.placement, plan.placement)) {
        if (managed.status !== 'restarting') managed.status = plan.status;
        continue;
      }
      this.options.logger.info('outputs', `placing ${plan.outputId}`, {
        placement: plan.placement.kind,
        display: plan.placement.kind === 'fullscreen' ? plan.placement.display.label : null,
        status: plan.status,
      });
      this.destroyWindow(managed);
      managed.placement = plan.placement;
      managed.status = plan.status;
      if (plan.placement.kind !== 'hidden') {
        managed.window = this.createWindow(plan.outputId, plan.placement);
      }
    }

    // Outputs removed from the configuration.
    for (const [id, managed] of this.outputs) {
      if (!configs.some((config) => config.id === id)) {
        this.destroyWindow(managed);
        this.outputs.delete(id);
      }
    }

    this.notifyChanged();
  }

  private controlDisplayId(): number {
    const control = this.controlWindow;
    return control && !control.isDestroyed()
      ? screen.getDisplayMatching(control.getBounds()).id
      : screen.getPrimaryDisplay().id;
  }

  private scheduleReconcile(): void {
    if (this.displayTimer) clearTimeout(this.displayTimer);
    this.displayTimer = setTimeout(() => {
      this.displayTimer = null;
      this.options.logger.info('outputs', 'displays changed', {
        displays: screen
          .getAllDisplays()
          .map((d) => ({ id: d.id, label: d.label, bounds: d.bounds })),
      });
      this.reconcile();
    }, DISPLAY_CHANGE_DEBOUNCE_MS);
  }

  private notifyChanged(): void {
    this.options.onChanged(this.snapshot());
  }

  private pushWindowConfigs(): void {
    for (const [id, window] of this.windows()) {
      const config = this.windowConfig(id);
      if (config) window.webContents.send(IpcChannel.outputWindowConfig, config);
    }
  }

  private destroyWindow(managed: ManagedOutput): void {
    if (managed.unresponsiveTimer) clearTimeout(managed.unresponsiveTimer);
    managed.unresponsiveTimer = null;
    const window = managed.window;
    managed.window = null;
    if (window && !window.isDestroyed()) {
      window.removeAllListeners('closed');
      window.destroy();
    }
  }

  private createWindow(
    outputId: string,
    placement: Exclude<OutputPlacement, { kind: 'hidden' }>,
  ): BrowserWindow {
    const { logger } = this.options;
    const fullscreen = placement.kind === 'fullscreen';
    const bounds = fullscreen ? placement.display.bounds : placement.bounds;
    const window = new BrowserWindow({
      ...bounds,
      frame: !fullscreen,
      skipTaskbar: fullscreen,
      title: `Output: ${outputId}`,
      backgroundColor: '#000000',
      show: false,
      webPreferences: this.options.webPreferences,
    });
    window.removeMenu();
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());

    window.once('ready-to-show', () => {
      if (window.isDestroyed()) return;
      if (fullscreen) {
        // Set bounds again after creation: avoids wrong sizes when the display uses a
        // different scale factor than the control display (Windows DPI scaling).
        window.setBounds(bounds);
        window.setFullScreen(true);
        // Keep notifications and other windows from covering the projector.
        window.setAlwaysOnTop(true, 'screen-saver');
      }
      window.showInactive();
    });

    window.webContents.on('render-process-gone', (_event, details) => {
      logger.error('outputs', `output ${outputId} renderer gone`, details);
      this.restart(outputId);
    });
    window.on('unresponsive', () => {
      logger.warn('outputs', `output ${outputId} unresponsive`);
      const managed = this.outputs.get(outputId);
      if (!managed || managed.unresponsiveTimer) return;
      managed.unresponsiveTimer = setTimeout(() => {
        managed.unresponsiveTimer = null;
        if (!window.isDestroyed()) {
          logger.error('outputs', `output ${outputId} hung, restarting`);
          window.webContents.forcefullyCrashRenderer();
        }
      }, UNRESPONSIVE_GRACE_MS);
    });
    window.on('responsive', () => {
      const managed = this.outputs.get(outputId);
      if (managed?.unresponsiveTimer) {
        clearTimeout(managed.unresponsiveTimer);
        managed.unresponsiveTimer = null;
        logger.info('outputs', `output ${outputId} responsive again`);
      }
    });
    window.webContents.on('console-message', (event) => {
      if (event.level === 'error' || event.level === 'warning') {
        logger.warn('output-console', `${outputId}: ${event.message}`, {
          source: event.sourceId,
          line: event.lineNumber,
        });
      }
    });
    // An output closed by the operator (e.g. Alt+F4) comes back: outputs are never "closed".
    window.on('closed', () => {
      const managed = this.outputs.get(outputId);
      if (managed?.window === window) {
        managed.window = null;
        logger.warn('outputs', `output ${outputId} window closed, reopening`);
        this.restart(outputId);
      }
    });

    loadPage(window, 'output', { outputId, ...this.options.query });
    return window;
  }

  private restart(outputId: string): void {
    const managed = this.outputs.get(outputId);
    if (!managed || this.disposed || managed.restartTimer) return;
    const now = Date.now();
    managed.crashes = [...pruneCrashes(managed.crashes, now), now];
    const delay = restartDelayMs(managed.crashes, now);
    managed.status = 'restarting';
    this.notifyChanged();
    managed.restartTimer = setTimeout(() => {
      managed.restartTimer = null;
      if (this.disposed) return;
      this.destroyWindow(managed);
      if (managed.placement.kind !== 'hidden') {
        managed.window = this.createWindow(outputId, managed.placement);
        // The new window pulls the current live state itself on load (use-live-state).
      }
      managed.status = managed.placement.kind === 'fullscreen' ? 'ok' : 'no-display';
      this.options.logger.info('outputs', `output ${outputId} recreated`, { delayMs: delay });
      this.notifyChanged();
    }, delay);
  }
}
