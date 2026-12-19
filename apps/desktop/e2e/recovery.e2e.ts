import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp } from './app';

test('after a crash the operator can resume what was on screen', async () => {
  const first = await launchApp();
  await first.control.fill('textarea', 'Amazing grace\nhow sweet the sound');
  await first.control.keyboard.press('Control+Enter');
  await first.control.keyboard.press('F4'); // Black
  // Recovery file is written with a short delay.
  const recoveryFile = join(first.userDataDir, 'recovery.json');
  await expect.poll(() => existsSync(recoveryFile)).toBe(true);
  await new Promise((r) => setTimeout(r, 500));
  await first.kill();

  const second = await launchApp([], { userDataDir: first.userDataDir });
  try {
    const banner = second.control.getByRole('alert');
    await expect(banner).toContainText('did not close properly');
    await expect(banner).toContainText('Amazing grace');
    await banner.getByRole('button', { name: 'Resume' }).click();
    await expect(banner).toHaveCount(0);

    const output = await second.output();
    const slide = output.locator('[data-layer="slide"]');
    await expect(slide).toHaveText('Amazing grace\nhow sweet the sound');
    await expect(slide).toBeHidden(); // still Black
    await expect(second.control.getByRole('button', { name: /Black/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  } finally {
    await second.close();
  }
});

test('a clean exit leaves nothing to resume and makes a backup', async () => {
  const first = await launchApp();
  await first.control.fill('textarea', 'Goodbye');
  await first.control.keyboard.press('Control+Enter');
  await new Promise((r) => setTimeout(r, 500));
  const dir = first.userDataDir;
  await first.app.close();
  expect(existsSync(join(dir, 'recovery.json'))).toBe(false);
  expect(existsSync(join(dir, 'library.db'))).toBe(true);
  expect(readdirSync(join(dir, 'backups')).some((name) => name.includes('startup'))).toBe(true);

  const second = await launchApp([], { userDataDir: dir });
  try {
    await expect(second.control.getByRole('heading', { name: /Live/ })).toBeVisible();
    await expect(second.control.getByRole('alert')).toHaveCount(0);
  } finally {
    await second.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('starting a new show instead of resuming dismisses the offer', async () => {
  const first = await launchApp();
  await first.control.fill('textarea', 'Old text');
  await first.control.keyboard.press('Control+Enter');
  await new Promise((r) => setTimeout(r, 600));
  await first.kill();

  const second = await launchApp([], { userDataDir: first.userDataDir });
  try {
    await expect(second.control.getByRole('alert')).toBeVisible();
    await second.control.getByRole('button', { name: 'Start fresh' }).click();
    await expect(second.control.getByRole('alert')).toHaveCount(0);
    const output = await second.output();
    await expect(output.locator('[data-layer="slide"]')).toHaveCount(0);
  } finally {
    await second.close();
  }
});
