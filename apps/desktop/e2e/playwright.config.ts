import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  timeout: 60_000,
  // Electron apps share displays and the single-instance lock: run one at a time.
  workers: 1,
  reporter: [['list']],
});
