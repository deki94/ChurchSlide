import { test } from '@playwright/test';
import { launchApp, showText } from './app';

test.skip(!process.env['CHURCHSLIDE_SCREENSHOTS'], 'manual: CHURCHSLIDE_SCREENSHOTS=1');

test('control window screenshot', async () => {
  const running = await launchApp();
  const { control } = running;
  await control.setViewportSize({ width: 1280, height: 860 });
  await showText(control, 'Amazing grace! How sweet the sound\nThat saved a wretch like me!');
  await control.getByRole('tab', { name: 'Settings' }).click();
  await control.getByRole('button', { name: 'Adjust' }).first().click();
  await control.screenshot({ path: process.env['CHURCHSLIDE_SCREENSHOTS'] + '/control.png' });
  await running.close();
});
