import { expect, test } from '@playwright/test';
import { launchApp, type RunningApp } from './app';

let running: RunningApp;
test.beforeEach(async () => {
  running = await launchApp();
});
test.afterEach(async () => {
  await running.close();
});

test('plan a service: add songs and a section, reorder, go live, keep it after restart', async () => {
  const { control } = running;
  await control.getByRole('button', { name: 'Add sample songs (development)' }).click();
  await control.getByRole('button', { name: 'New', exact: true }).click();

  const items = control.getByRole('list', { name: 'Service items' });
  await control.getByLabel('New section title').fill('Worship');
  await control.getByLabel('New section title').press('Enter');
  await control.getByRole('button', { name: 'Add Amazing Grace to the service' }).click();
  await control.getByRole('button', { name: 'Add Holy, Holy, Holy to the service' }).click();
  await expect(items.getByRole('listitem')).toHaveCount(3);

  // Move "Holy, Holy, Holy" above "Amazing Grace".
  await items.getByRole('button', { name: 'Holy, Holy, Holy' }).click();
  await control.getByRole('button', { name: 'Move up' }).click();
  await expect(items.getByRole('listitem').nth(1)).toContainText('Holy, Holy, Holy');

  // Selecting the item shows its slides; taking one live marks the item.
  await expect(control.getByRole('heading', { name: 'Holy, Holy, Holy' })).toBeVisible();
  await control.locator('.slide-grid .slide-card').first().click();
  const output = await running.output();
  await expect(output.locator('[data-layer="slide"]')).toContainText('Lord God Almighty');
  await expect(items.locator('.playlist-item.live')).toContainText('Holy, Holy, Holy');

  await control.getByLabel('Service name').fill('Christmas service');
  await expect
    .poll(async () => (await control.getByLabel('Open service').textContent()) ?? '')
    .toContain('Christmas service');

  const dir = running.userDataDir;
  await running.app.close();
  running = await launchApp([], { userDataDir: dir });
  const reopened = running.control.getByRole('list', { name: 'Service items' });
  await expect(reopened.getByRole('listitem')).toHaveCount(3);
  await expect(reopened.getByRole('listitem').nth(1)).toContainText('Holy, Holy, Holy');
  await expect(running.control.getByLabel('Service name')).toHaveValue('Christmas service');
});

test('Next at the end of a song continues with the next song of the service', async () => {
  const { control } = running;
  await control.getByRole('button', { name: 'Add sample songs (development)' }).click();
  await control.getByRole('button', { name: 'New', exact: true }).click();
  await control.getByRole('button', { name: 'Add Holy, Holy, Holy to the service' }).click();
  await control.getByLabel('New section title').fill('Word');
  await control.getByLabel('New section title').press('Enter');
  await control.getByRole('button', { name: 'Add Amazing Grace to the service' }).click();

  const items = control.getByRole('list', { name: 'Service items' });
  await items.getByRole('button', { name: 'Holy, Holy, Holy' }).click();
  const cards = control.locator('.slide-grid .slide-card');
  await cards.last().click();
  const next = control.getByLabel('Next slide');
  await expect(next).toContainText('Amazing Grace');
  await expect(next).toContainText('Amazing grace, how sweet the sound');

  const output = await running.output();
  await control.keyboard.press('Space');
  await expect(output.locator('[data-layer="slide"]')).toContainText('Amazing grace, how sweet');
  await expect(control.getByRole('heading', { name: 'Amazing Grace' })).toBeVisible();
  await expect(items.locator('.playlist-item.live')).toContainText('Amazing Grace');

  await control.keyboard.press('ArrowLeft');
  await expect(output.locator('[data-layer="slide"]')).toContainText('glassy sea');
});
