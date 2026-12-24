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
  await control.getByRole('button', { name: 'Text 1' }).click();
  await control.getByLabel('Object text').fill('Service starts in');
  // Add a text under the time and make it wider by dragging its corner.
  await control
    .getByRole('toolbar', { name: 'Add to the slide' })
    .getByRole('button', { name: 'Text' })
    .click();
  await control.getByLabel('Object text').fill('Welcome!');
  await control.getByLabel('Top').fill('800');
  await control.getByLabel('Font', { exact: true }).selectOption('Georgia');
  const before = Number(await control.getByLabel('Width').inputValue());
  const handle = control.getByLabel('Resize se');
  const at = await handle.boundingBox();
  if (!at) throw new Error('no handle');
  await control.mouse.move(at.x + 4, at.y + 4);
  await control.mouse.down();
  await control.mouse.move(at.x + 60, at.y + 4, { steps: 5 });
  await control.mouse.up();
  await expect
    .poll(async () => Number(await control.getByLabel('Width').inputValue()))
    .toBeGreaterThan(before);
  await control.getByRole('tab', { name: 'Show' }).click();
  await addText(control, 'Welcome', 'Welcome to church');

  const items = control.getByRole('list', { name: 'Service items' }).getByRole('listitem');
  await items.first().getByRole('button').first().click();
  // The control window's clock drives "go to the next item"; outputs use the real clock.
  await control.clock.install();
  await control.getByRole('button', { name: 'Start', exact: true }).click();

  const output = await running.output();
  await expect(output.locator('[data-design-text="Service starts in"]')).toBeVisible();
  await expect(output.locator('[data-design-text="Welcome!"]')).toHaveCSS('font-family', /Georgia/);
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

test('the kind of countdown can be set in the Edit view too', async () => {
  const { control } = running;
  await control.getByRole('button', { name: 'New service' }).click();
  await control.getByRole('button', { name: 'Add countdown' }).click();
  await control.getByRole('tab', { name: 'Edit' }).click();
  await expect(control.getByRole('radio', { name: 'For minutes' })).toHaveCount(0);
  await control.getByRole('button', { name: 'Countdown text 2' }).click();
  await control.getByRole('radio', { name: 'For minutes' }).click();
  await control.getByLabel('Minutes').fill('5');
  await expect(control.locator('.design-stage [data-design-text]').nth(1)).toHaveAttribute(
    'data-design-text',
    /^(5:00|4:5\d)$/,
  );
});

test('Clear text hides the countdown but it keeps counting', async () => {
  const { control } = running;
  await control.getByRole('button', { name: 'New service' }).click();
  await control.getByRole('button', { name: 'Add countdown' }).click();
  await control.getByRole('radio', { name: 'For minutes' }).click();
  await control.getByLabel('Minutes').fill('10');
  await control.getByRole('button', { name: 'Start', exact: true }).click();
  const output = await running.output();
  const time = output.locator('[data-layer="timer"]');
  await expect(time).toHaveAttribute('data-timer-text', /^(10:00|9:5\d)$/);

  await control.keyboard.press('F1');
  await expect(time).toHaveCount(0);
  await control.waitForTimeout(2100);
  await control.getByRole('button', { name: 'Show again' }).click();
  // Same end time: it went on counting while hidden.
  await expect(time).toHaveAttribute('data-timer-text', /^9:5[0-8]$/);
});
