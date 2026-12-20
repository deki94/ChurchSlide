import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';

const appDir = resolve(import.meta.dirname, '..');

export interface RunningApp {
  app: ElectronApplication;
  control: Page;
  userDataDir: string;
  /** Waits for the output window with the given id (a fresh one after a restart). */
  output(outputId?: string): Promise<Page>;
  /** Closes the app normally and deletes its data folder. */
  close(): Promise<void>;
  /** Simulates a crash or power cut: kills the process, keeps the data folder. */
  kill(): Promise<void>;
}

export interface LaunchOptions {
  /** Reuse an existing data folder (e.g. after kill()). */
  userDataDir?: string;
}

/** Launches the built app (out/) with an isolated user data folder. */
export async function launchApp(
  extraArgs: string[] = [],
  options: LaunchOptions = {},
): Promise<RunningApp> {
  const userDataDir = options.userDataDir ?? mkdtempSync(join(tmpdir(), 'churchslide-e2e-'));
  const isRootOnLinux = process.platform === 'linux' && process.getuid?.() === 0;
  const app = await electron.launch({
    args: [...(isRootOnLinux ? ['--no-sandbox'] : []), appDir, ...extraArgs],
    cwd: appDir,
    env: { ...process.env, CHURCHSLIDE_USER_DATA_DIR: userDataDir },
  });

  const findWindow = async (
    predicate: (url: string) => boolean,
    timeout = 15_000,
  ): Promise<Page> => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const page = app.windows().find((w) => !w.isClosed() && predicate(w.url()));
      if (page) {
        await page.waitForLoadState('domcontentloaded');
        return page;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('Window not found');
  };

  const control = await findWindow((url) => url.includes('control.html'));
  return {
    app,
    control,
    userDataDir,
    output: (outputId = 'main') => findWindow((url) => url.includes(`outputId=${outputId}`)),
    close: async () => {
      await app.close();
      rmSync(userDataDir, { recursive: true, force: true });
    },
    kill: async () => {
      const exited = new Promise((resolve) => app.process().once('exit', resolve));
      app.process().kill('SIGKILL');
      await exited;
    },
  };
}

/** Puts free text on the outputs through the command bus (for tests about outputs, not the UI). */
export async function showText(control: Page, text: string): Promise<void> {
  await control.evaluate(async (value) => {
    const api = (globalThis as unknown as Record<string, unknown>)['churchslide'] as {
      dispatch: (command: unknown) => Promise<{ ok: true } | { ok: false; error: string }>;
    };
    const result = await api.dispatch({ type: 'slide.showText', text: value });
    if (!result.ok) throw new Error(result.error);
  }, text);
}

/** Adds a text item to the service through the "Add text" popup (creates a service if needed). */
export async function addText(control: Page, name: string, text: string): Promise<void> {
  const addButton = control.getByRole('button', { name: 'Add text' });
  if (!(await addButton.isVisible())) {
    await control.getByRole('button', { name: 'New', exact: true }).click();
  }
  await addButton.click();
  const dialog = control.getByRole('dialog', { name: 'New text' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByLabel('Text', { exact: true }).fill(text);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await control.getByRole('heading', { name }).waitFor();
}
