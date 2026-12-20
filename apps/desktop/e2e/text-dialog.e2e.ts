import { expect, test } from '@playwright/test';
import { launchApp, type RunningApp } from './app';

let running: RunningApp;
test.beforeEach(async () => {
  running = await launchApp();
});
test.afterEach(async () => {
  await running.close();
});

test('new text: an empty line starts a new slide, Cancel adds nothing', async () => {
  const { control } = running;
  await expect(control.getByText('Pick a song, video or text')).toBeVisible();
  await expect(control.getByRole('tab', { name: 'Text' })).toHaveCount(0);

  await control.getByRole('button', { name: 'New', exact: true }).click();
  await control.getByRole('button', { name: 'Add text' }).click();
  const dialog = control.getByRole('dialog', { name: 'New text' });
  await dialog.getByLabel('Text', { exact: true }).fill('Welcome!\nPlease sit\n\nPrayer at 19:00');
  await expect(dialog).toContainText('2 slides');
  await control.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const items = control.getByRole('list', { name: 'Service items' }).getByRole('listitem');
  await expect(items).toHaveCount(0);

  await control.getByRole('button', { name: 'Add text' }).click();
  await dialog.getByLabel('Name').fill('Welcome');
  await dialog.getByLabel('Text', { exact: true }).fill('Welcome!\nPlease sit\n\nPrayer at 19:00');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Welcome');

  await control.getByRole('button', { name: /Slide 1/ }).click();
  const output = await running.output();
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Welcome!\nPlease sit');
  await control.keyboard.press('Space');
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Prayer at 19:00');
});
