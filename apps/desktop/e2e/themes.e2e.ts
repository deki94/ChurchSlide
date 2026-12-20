import { expect, test } from '@playwright/test';
import { addText, launchApp, type RunningApp } from './app';

let running: RunningApp;
test.beforeEach(async () => {
  running = await launchApp();
});
test.afterEach(async () => {
  await running.close();
});

test('a new theme used for text changes how text looks on the output', async () => {
  const { control } = running;
  await control.getByRole('tab', { name: 'Themes' }).click();
  // The built-in theme exists and is the default for songs and text.
  await expect(control.getByRole('list', { name: 'Themes' })).toContainText('Lyrics');

  await control.getByRole('button', { name: 'New theme' }).click();
  await control.getByLabel('Theme name').fill('Big yellow');
  await control.getByLabel('Text color').fill('#ffcc00');
  await control.getByRole('spinbutton', { name: 'Size', exact: true }).fill('120');
  await control.getByRole('button', { name: 'Use for text' }).click();
  await expect(control.getByRole('button', { name: 'Default for text ✓' })).toBeVisible();
  await expect(control.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

  await addText(control, 'Welcome', 'Hello');
  await control.getByRole('button', { name: /Slide 1/ }).click();
  const output = await running.output();
  const paragraph = output.locator('[data-layer="slide"] p');
  await expect(paragraph).toHaveText('Hello');
  await expect(paragraph).toHaveCSS('color', 'rgb(255, 204, 0)');
  await expect(paragraph).toHaveAttribute('data-fit-size', '120');
});

test('the default theme fades from one slide to the next', async () => {
  const { control } = running;
  const output = await running.output();
  await addText(control, 'Two slides', 'First\n\nSecond');
  await control.getByRole('button', { name: /Slide 1/ }).click();
  await expect(output.locator('[data-layer="slide"]')).toHaveText('First');
  await control.keyboard.press('Space');
  // During the fade the old slide is still there, then it is removed.
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Second');
  await expect(output.locator('[data-layer="slide-leaving"]')).toHaveCount(0, { timeout: 2000 });
});
