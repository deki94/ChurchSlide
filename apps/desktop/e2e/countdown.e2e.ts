import { expect, test } from '@playwright/test';
import { addText, launchApp, type RunningApp } from './app';

let running: RunningApp;
test.beforeEach(async () => {
  running = await launchApp();
});
test.afterEach(async () => {
  await running.close();
});

test('a countdown runs on the output and moves on to the next item at 0:00', async () => {
  const { control } = running;
  await control.getByRole('button', { name: 'New service' }).click();
  await control.getByRole('button', { name: 'Add countdown' }).click();
  await expect(control.getByRole('heading', { name: /Countdown to \d\d:00/ })).toBeVisible();

  await control.getByRole('radio', { name: 'For minutes' }).click();
  await control.getByLabel('Minutes').fill('1');
  await control.getByRole('tab', { name: 'Edit' }).click();
  await control.getByLabel('Text above').fill('Service starts in');
  await control.getByLabel('Text below').fill('Welcome!');
  await control.getByLabel('Font').selectOption('Georgia');
  await expect(control.getByRole('heading', { name: 'Service starts in' })).toBeVisible();
  await control.getByRole('tab', { name: 'Show' }).click();
  await addText(control, 'Welcome', 'Welcome to church');

  const items = control.getByRole('list', { name: 'Service items' }).getByRole('listitem');
  await items.first().getByRole('button').first().click();
  // The control window's clock drives "go to the next item"; outputs use the real clock.
  await control.clock.install();
  await control.getByRole('button', { name: 'Start', exact: true }).click();

  const output = await running.output();
  await expect(output.locator('[data-timer-label]')).toHaveText('Service starts in');
  await expect(output.locator('[data-timer-below]')).toHaveText('Welcome!');
  await expect(output.locator('[data-timer-below]')).toHaveCSS('font-family', /Georgia/);
  await expect(output.locator('[data-timer-text]')).toHaveAttribute(
    'data-timer-text',
    /^(1:00|0:5\d)$/,
  );
  await expect(items.first()).toHaveClass(/live/);

  await control.clock.fastForward('01:05');
  await expect(output.locator('[data-layer="slide"]')).toHaveText('Welcome to church');
  await expect(items.nth(1)).toHaveClass(/live/);
});

test('a clock item shows the time of day', async () => {
  const { control } = running;
  await control.getByRole('button', { name: 'New service' }).click();
  await control.getByRole('button', { name: 'Add countdown' }).click();
  await control.getByRole('radio', { name: 'Clock' }).click();
  await control.getByRole('button', { name: 'Start', exact: true }).click();
  const output = await running.output();
  await expect(output.locator('[data-timer-text]')).toHaveAttribute(
    'data-timer-text',
    /^\d{1,2}:\d\d$/,
  );
  // Saved with the service.
  const dir = running.userDataDir;
  await running.app.close();
  running = await launchApp([], { userDataDir: dir });
  await expect(
    running.control.getByRole('list', { name: 'Service items' }).getByRole('listitem').first(),
  ).toContainText('Clock');
});

test('Settings shows screens, backups and help, and Show goes back', async () => {
  const { control } = running;
  await control.getByRole('tab', { name: 'Settings' }).click();
  await expect(control.getByRole('heading', { name: 'Screens' })).toBeVisible();
  await expect(control.getByRole('button', { name: 'Identify screens' })).toBeVisible();
  await control.getByRole('button', { name: 'Backups' }).click();
  await expect(control.getByRole('heading', { name: 'Backups' })).toBeVisible();
  await control.getByRole('button', { name: 'Help' }).click();
  await expect(control.getByRole('button', { name: 'Copy diagnostics' })).toBeVisible();
  await control.getByRole('tab', { name: 'Show' }).click();
  await expect(control.getByRole('button', { name: 'New service' })).toBeVisible();
});
