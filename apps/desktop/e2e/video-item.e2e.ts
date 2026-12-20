import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type RunningApp } from './app';

let running: RunningApp;
test.beforeEach(async () => {
  running = await launchApp();
});
test.afterEach(async () => {
  await running.close();
});

const fixture = (name: string) => resolve(import.meta.dirname, 'fixtures', name);

test('a video in the service plays in front, pauses, and moves on when it ends', async () => {
  const { control, app } = running;
  await app.evaluate(
    ({ dialog }, filePaths) => {
      dialog.showOpenDialog = (() =>
        Promise.resolve({ canceled: false, filePaths })) as typeof dialog.showOpenDialog;
    },
    [fixture('loop.mp4')],
  );

  await control.getByRole('button', { name: 'New', exact: true }).click();
  await control.getByRole('tab', { name: 'Media' }).click();
  await control.getByRole('button', { name: 'Add pictures and videos' }).click();
  const add = control.getByRole('button', { name: 'Add loop.mp4 to the service' });
  await add.click();
  await add.click();

  const items = control.getByRole('list', { name: 'Service items' }).getByRole('listitem');
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText('Video · loop');

  // First video: go on to the next item when it ends.
  await items.first().getByRole('button').first().click();
  await control.getByLabel('Go to the next item when it ends').check();
  await control.getByRole('button', { name: 'Play from the start' }).click();

  const output = await running.output();
  const video = output.locator('video[data-layer="video"]');
  await expect(video).toHaveAttribute('data-playing', '');
  await expect
    .poll(() => video.evaluate((v) => (v as unknown as { muted: boolean }).muted))
    .toBe(false);
  await expect(items.first()).toHaveClass(/live/);

  // After 2 s the second item is live by itself.
  await expect(items.nth(1)).toHaveClass(/live/, { timeout: 8000 });

  // Pause holds the picture.
  await control.getByRole('button', { name: 'Pause' }).click();
  await expect(video).not.toHaveAttribute('data-playing', '');
  await expect
    .poll(() => video.evaluate((v) => (v as unknown as { paused: boolean }).paused))
    .toBe(true);
  await control.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(video).toHaveAttribute('data-playing', '');
});
