import { test } from '@playwright/test';
import { launchApp } from './app';

test.skip(!process.env['CHURCHSLIDE_SCREENSHOTS'], 'manual: CHURCHSLIDE_SCREENSHOTS=1');

test('control window screenshot', async () => {
  const running = await launchApp();
  const { control } = running;
  await control.setViewportSize({ width: 1280, height: 860 });
  await control.fill(
    'textarea',
    'Amazing grace! How sweet the sound\nThat saved a wretch like me!',
  );
  await control.keyboard.press('Control+Enter');
  await control.getByRole('button', { name: 'Adjust' }).first().click();
  await control.screenshot({ path: process.env['CHURCHSLIDE_SCREENSHOTS'] + '/control.png' });
  await running.close();
});
