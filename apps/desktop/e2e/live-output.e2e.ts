import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type RunningApp } from './app';

let running: RunningApp;

test.beforeEach(async () => {
  running = await launchApp();
});
test.afterEach(async () => {
  await running.close();
});

const slideOf = (page: Awaited<ReturnType<RunningApp['output']>>) =>
  page.locator('[data-layer="slide"]');

test('text typed in the control window appears on the output and can be cleared', async () => {
  const { control } = running;
  const output = await running.output();

  await control.fill('textarea', 'Svätý, svätý, svätý\nPán Boh všemohúci');
  await control.keyboard.press('Control+Enter');
  await expect(slideOf(output)).toHaveText('Svätý, svätý, svätý\nPán Boh všemohúci');

  await control.keyboard.press('F1');
  await expect(slideOf(output)).toHaveCount(0);
});

test('Black hides the output without clearing it; taking a slide live shows it again', async () => {
  const { control } = running;
  const output = await running.output();
  await control.fill('textarea', 'Hidden?');
  await control.keyboard.press('Control+Enter');
  await expect(slideOf(output)).toBeVisible();

  await control.getByRole('button', { name: /Black/ }).click();
  await expect(slideOf(output)).toBeHidden();
  await expect(control.getByRole('button', { name: /Black/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await control.locator('textarea').click();
  await control.keyboard.press('Control+Enter');
  await expect(slideOf(output)).toBeVisible();
});

test('a crashed output window comes back with the same content (R-REL-4)', async () => {
  const { app, control } = running;
  const output = await running.output();
  await control.fill('textarea', 'Still here after a crash');
  await control.keyboard.press('Control+Enter');
  await expect(slideOf(output)).toBeVisible();

  const crashedAt = Date.now();
  await app.evaluate(({ BrowserWindow }) => {
    const target = BrowserWindow.getAllWindows().find((w) =>
      w.webContents.getURL().includes('outputId=main'),
    );
    target?.webContents.forcefullyCrashRenderer();
  });

  await expect
    .poll(
      async () => {
        const fresh = await running.output().catch(() => null);
        if (!fresh || fresh === output) return null;
        return (
          (await slideOf(fresh)
            .textContent()
            .catch(() => null)) ?? null
        );
      },
      { timeout: 5000 },
    )
    .toBe('Still here after a crash');
  expect(Date.now() - crashedAt).toBeLessThan(5000);

  // The control window keeps working.
  await control.keyboard.press('F1');
  await expect(slideOf(await running.output())).toHaveCount(0);
});

test('picture adjustment is saved to settings.json', async () => {
  const { control, userDataDir } = running;
  await control.getByRole('button', { name: 'Adjust' }).first().click();
  await control
    .getByRole('combobox')
    .filter({ hasText: 'Keep proportions' })
    .selectOption('stretch');

  await expect
    .poll(() => {
      try {
        const settings = JSON.parse(readFileSync(join(userDataDir, 'settings.json'), 'utf8'));
        return settings.outputs[0].adjustment.fit;
      } catch {
        return null;
      }
    })
    .toBe('stretch');
});

test('long text shrinks to fit the screen, short text keeps the full size (R-THEME-1)', async () => {
  const { control } = running;
  const output = await running.output();
  const paragraph = output.locator('[data-layer="slide"] p');

  await control.fill('textarea', 'Short line');
  await control.keyboard.press('Control+Enter');
  await expect(paragraph).toHaveAttribute('data-fit-size', '96');

  const long = Array.from(
    { length: 12 },
    (_, i) => `This is a fairly long line number ${i + 1}`,
  ).join('\n');
  await control.fill('textarea', long);
  await control.keyboard.press('Control+Enter');
  await expect
    .poll(async () => Number(await paragraph.getAttribute('data-fit-size')))
    .toBeLessThan(96);
  const size = Number(await paragraph.getAttribute('data-fit-size'));
  expect(size).toBeGreaterThanOrEqual(44);
  // Everything fits inside the text box.
  const fits = await paragraph.evaluate((p) => {
    const box = p.parentElement;
    return box !== null && p.scrollHeight <= box.clientHeight + 1;
  });
  expect(fits || size === 44).toBe(true);
});
