import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type RunningApp, showText } from './app';

let running: RunningApp;
test.beforeEach(async () => {
  running = await launchApp();
});
test.afterEach(async () => {
  await running.close();
});

const fixture = (name: string) => resolve(import.meta.dirname, 'fixtures', name);

/** Answers the next file dialog with these files. */
async function chooseFiles(app: RunningApp['app'], paths: string[]): Promise<void> {
  await app.evaluate(({ dialog }, filePaths) => {
    dialog.showOpenDialog = (() =>
      Promise.resolve({ canceled: false, filePaths })) as typeof dialog.showOpenDialog;
  }, paths);
}

test('add pictures and videos, flag a broken file, show them behind the text', async () => {
  const { control, app } = running;
  await control.getByRole('tab', { name: 'Media' }).click();
  await chooseFiles(app, [
    fixture('picture.png'),
    fixture('loop.mp4'),
    fixture('broken.mp4'),
    fixture('picture.png'),
  ]);
  await control.getByRole('button', { name: 'Add pictures and videos' }).click();
  await expect(control.getByText('3 added · 1 already in the library')).toBeVisible();

  const grid = control.getByRole('list', { name: 'Media' });
  await expect(grid.getByRole('button', { name: 'broken.mp4 (Cannot be shown)' })).toBeDisabled();
  const video = grid.getByRole('button', { name: 'loop.mp4', exact: true });
  await expect(video).toBeEnabled();
  await expect(video).toContainText('0:02');

  const output = await running.output();
  const picture = grid.getByRole('button', { name: 'picture.png', exact: true });
  // One click only picks it; nothing changes on screen.
  await picture.click();
  await expect(picture).toHaveAttribute('aria-pressed', 'true');
  await expect(output.locator('[data-layer="background"]')).toHaveCount(0);
  await picture.dblclick();
  await expect(output.locator('img[data-layer="background"]')).toHaveAttribute(
    'src',
    /csmedia:\/\/media\//,
  );

  await video.click();
  await control.getByRole('button', { name: 'Show behind text' }).click();
  const playing = output.locator('video[data-layer="background"]');
  await expect(playing).toHaveAttribute('loop', '');
  await expect
    .poll(() => playing.evaluate((v) => (v as unknown as { currentTime: number }).currentTime))
    .toBeGreaterThan(0);
  await expect(video).toHaveClass(/live/);

  // Text stays on top of the video.
  await showText(control, 'Welcome');
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Welcome');
  await expect(playing).toBeVisible();
});
