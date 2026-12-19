import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyCommand, initialLiveState } from '@churchslide/core';
import { createLogger } from './logger';
import { RecoveryStore } from './recovery-store';

const dirs: string[] = [];
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'cs-recovery-'));
  dirs.push(dir);
  const file = join(dir, 'recovery.json');
  const store = new RecoveryStore(
    file,
    () => 'C:\\loop.mp4',
    createLogger({ dir: join(dir, 'logs') }),
  );
  return { file, store };
}
afterEach(() => {
  vi.useRealTimers();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const live = applyCommand(initialLiveState, { type: 'slide.showText', text: 'Amazing grace' });

describe('RecoveryStore', () => {
  it('saves the live state after a short debounce', () => {
    vi.useFakeTimers();
    const { file, store } = setup();
    store.update(live);
    expect(existsSync(file)).toBe(false);
    vi.advanceTimersByTime(300);
    expect(JSON.parse(readFileSync(file, 'utf8')).slideText).toBe('Amazing grace');
  });

  it('reports a pending snapshot after an unclean exit, none after a clean one', () => {
    const { store } = setup();
    store.update(live);
    store.flush();
    expect(store.readPending()?.slideText).toBe('Amazing grace');
    store.markCleanExit();
    expect(store.readPending()).toBeNull();
  });

  it('ignores corrupt and empty files', () => {
    const { file, store } = setup();
    writeFileSync(file, '{ broken');
    expect(store.readPending()).toBeNull();
    store.update(initialLiveState);
    store.flush();
    expect(store.readPending()).toBeNull();
  });
});
