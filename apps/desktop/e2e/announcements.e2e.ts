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

test('announcement slides with text and a picture go live one after another', async () => {
  const { control, app } = running;
  await app.evaluate(
    ({ dialog }, filePaths) => {
      dialog.showOpenDialog = (() =>
        Promise.resolve({ canceled: false, filePaths })) as typeof dialog.showOpenDialog;
    },
    [resolve(import.meta.dirname, 'fixtures', 'picture.png')],
  );
  await control.getByRole('tab', { name: 'Media' }).click();
  await control.getByRole('button', { name: 'Add pictures and videos' }).click();
  await expect(
    control.getByRole('list', { name: 'Media' }).getByRole('button', { name: 'picture.png' }),
  ).toBeEnabled();

  await control.getByRole('button', { name: 'New', exact: true }).click();
  await control.getByRole('button', { name: 'Add announcement' }).click();
  await expect(control.getByText('No slides yet.')).toBeVisible();

  await control.getByRole('radio', { name: 'Edit' }).click();
  await control.getByLabel('Text of slide 1').fill('Youth night on Friday');
  await control.getByRole('button', { name: 'Add slide' }).click();
  await control.getByLabel('Picture of slide 2').selectOption({ label: 'picture.png' });
  await control.getByLabel('Announcement title').fill('This week');
  await control.getByLabel('Text of slide 1').click();

  const items = control.getByRole('list', { name: 'Service items' }).getByRole('listitem');
  await expect(items.first()).toContainText('This week');

  await control.getByRole('radio', { name: 'Live' }).click();
  await control.getByRole('button', { name: /Slide 1/ }).click();
  const output = await running.output();
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Youth night on Friday');

  await control.keyboard.press('Space');
  await expect(output.locator('img[data-layer="slide-image"]')).toHaveAttribute(
    'src',
    /csmedia:\/\/media\//,
  );
  await expect(items.first()).toHaveClass(/live/);

  // Saved with the service.
  const dir = running.userDataDir;
  await running.app.close();
  running = await launchApp([], { userDataDir: dir });
  const reopened = running.control
    .getByRole('list', { name: 'Service items' })
    .getByRole('listitem');
  await expect(reopened.first()).toContainText('This week');
});
