import { expect, test } from '@playwright/test';
import { launchApp, type RunningApp } from './app';

let running: RunningApp;
test.beforeEach(async () => {
  running = await launchApp();
});
test.afterEach(async () => {
  await running.close();
});

test('create a song, edit it, find it without diacritics and show a slide', async () => {
  const { control } = running;
  await control.getByRole('button', { name: 'New song' }).click();
  await control
    .getByRole('dialog', { name: 'New song' })
    .getByRole('button', { name: 'Create' })
    .click();
  await expect(control.getByRole('radio', { name: 'Edit' })).toHaveAttribute(
    'aria-checked',
    'true',
  );

  await control.getByLabel('Title').fill('Svätý Pán');
  await control
    .getByLabel('Verse 1 lyrics')
    .fill('Svätý, svätý, svätý\nPán Boh všemohúci\n\nCelá zem je plná');
  await control.getByRole('button', { name: '+ Chorus' }).click();
  await control.getByLabel('Chorus lyrics').fill('Hosanna na výsostiach');
  await control.getByLabel('Order of sections').fill('V1 C V1 C');
  await expect(control.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

  // Library search ignores diacritics.
  await control.getByLabel('Search songs').fill('svaty pan');
  await expect(control.getByRole('list', { name: 'Songs' }).getByRole('button')).toHaveCount(1);

  await control.getByRole('radio', { name: 'Live' }).click();
  await expect(control.getByRole('heading', { name: 'Svätý Pán' })).toBeVisible();
  const cards = control.locator('.slide-grid .slide-card');
  await expect(cards).toHaveCount(6); // V1 (2 slides) C V1 (2) C

  await cards.nth(1).click();
  const output = await running.output();
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Celá zem je plná');

  await control
    .getByRole('toolbar', { name: 'Jump to section' })
    .getByRole('button', { name: 'C' })
    .click();
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Hosanna na výsostiach');

  // Keyboard: Space / arrows move through the song, also over repeated sections.
  const slide = output.locator('[data-layer="slide"]');
  await control.keyboard.press('Space');
  await expect(slide).toHaveText('Svätý, svätý, svätý\nPán Boh všemohúci');
  await expect(cards.nth(3)).toHaveAttribute('aria-pressed', 'true');
  await control.keyboard.press('ArrowRight');
  await control.keyboard.press('ArrowRight');
  await expect(slide).toHaveText('Hosanna na výsostiach');
  await expect(cards.nth(5)).toHaveAttribute('aria-pressed', 'true');
  await control.keyboard.press('ArrowLeft');
  await expect(slide).toHaveText('Celá zem je plná');

  // Clear text keeps the place in the song; Next continues.
  await control.keyboard.press('F1');
  await expect(slide).toHaveCount(0);
  await control.keyboard.press('PageDown');
  await expect(slide).toHaveText('Hosanna na výsostiach');
});

test('songs survive a restart', async () => {
  const { control } = running;
  await control.getByRole('button', { name: 'New song' }).click();
  await control
    .getByRole('dialog', { name: 'New song' })
    .getByRole('button', { name: 'Create' })
    .click();
  await control.getByLabel('Title').fill('Amazing Grace');
  await expect(control.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  // Wait for the debounced save of the title.
  await expect(control.getByRole('list', { name: 'Songs' })).toContainText('Amazing Grace');
  const dir = running.userDataDir;
  await running.app.close();

  running = await launchApp([], { userDataDir: dir });
  await expect(running.control.getByRole('list', { name: 'Songs' })).toContainText('Amazing Grace');
});

test('development build can add sample songs once', async () => {
  const { control } = running;
  const add = control.getByRole('button', { name: 'Add sample songs (development)' });
  await add.click();
  const list = control.getByRole('list', { name: 'Songs' });
  await expect(list.getByRole('button')).toHaveCount(3);
  await add.click();
  await expect(list.getByRole('button')).toHaveCount(3);
  await list.getByRole('button', { name: /Blessed Assurance/ }).click();
  await expect(control.locator('.slide-grid .slide-card')).toHaveCount(6);
});

test('pasted lyrics become a song with parts in the sung order', async () => {
  const { control } = running;
  await control.getByRole('button', { name: 'New song' }).click();
  const dialog = control.getByRole('dialog', { name: 'New song' });
  await dialog.getByLabel('Song title').fill('Pasted song');
  await dialog
    .getByLabel('Lyrics')
    .fill('[Verse 1]\nFirst line\n\n[Refrén]\nSing it\n\n[Verse 2]\nSecond line\n\n[Refrén]');
  await expect(dialog).toContainText('Verse 1 · Refrén · Verse 2');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(control.getByRole('heading', { name: 'Pasted song' })).toBeVisible();
  await expect(control.locator('.slide-grid .slide-card')).toHaveCount(4);
  await expect(control.locator('.slide-grid .slide-card').nth(3)).toContainText('Sing it');
});
