import { expect, test } from '@playwright/test';
import { addText, launchApp, type RunningApp } from './app';

let running: RunningApp;
test.beforeEach(async () => {
  running = await launchApp();
});
test.afterEach(async () => {
  await running.close();
});

test('↑/↓ pick service items, Previous/Next buttons step slides, Clear lights up', async () => {
  const { control } = running;
  await addText(control, 'Welcome', 'Hello\n\nSit down');
  await addText(control, 'Prayer', 'Let us pray');
  const clearText = control.getByRole('button', { name: /Clear text/ });
  await expect(clearText).toHaveClass(/idle/);

  // Arrow keys pick items without putting anything on screen.
  await control.locator('body').click({ position: { x: 5, y: 5 } });
  await control.keyboard.press('ArrowUp');
  await expect(control.getByRole('heading', { name: 'Welcome' })).toBeVisible();
  await control.keyboard.press('ArrowDown');
  await expect(control.getByRole('heading', { name: 'Prayer' })).toBeVisible();
  const output = await running.output();
  await expect(output.locator('[data-layer="slide"]')).toHaveCount(0);

  await control.keyboard.press('ArrowUp');
  await control.getByRole('button', { name: /Slide 1/ }).click();
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Hello');
  await expect(clearText).not.toHaveClass(/idle/);

  await control.getByRole('button', { name: 'Next slide' }).click();
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Sit down');
  await control.getByRole('button', { name: 'Next slide' }).click();
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Let us pray');
  await control.getByRole('button', { name: 'Previous slide' }).click();
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Sit down');
});
