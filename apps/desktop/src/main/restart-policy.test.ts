import { describe, expect, it } from 'vitest';
import { pruneCrashes, restartDelayMs } from './restart-policy';

describe('restartDelayMs', () => {
  it('restarts quickly after a single crash', () => {
    expect(restartDelayMs([1000], 1000)).toBe(250);
    expect(restartDelayMs([], 1000)).toBe(250);
  });

  it('backs off on repeated crashes within a minute, capped at 5 s', () => {
    const now = 100_000;
    expect(restartDelayMs([now - 3000, now], now)).toBe(500);
    expect(restartDelayMs([now - 3000, now - 2000, now], now)).toBe(1000);
    expect(
      restartDelayMs(
        Array.from({ length: 10 }, (_, i) => now - i),
        now,
      ),
    ).toBe(5000);
  });

  it('forgets crashes older than a minute', () => {
    const now = 200_000;
    expect(restartDelayMs([now - 120_000, now - 90_000, now], now)).toBe(250);
    expect(pruneCrashes([now - 120_000, now - 1000], now)).toEqual([now - 1000]);
  });
});
