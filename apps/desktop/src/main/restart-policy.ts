/** Crashes older than this no longer count towards the backoff. */
export const CRASH_WINDOW_MS = 60_000;
const BASE_DELAY_MS = 250;
const MAX_DELAY_MS = 5_000;

/**
 * Delay before recreating a crashed output window (R-REL-4).
 * First crash: restart almost immediately (target < 2 s on screen). Repeated
 * crashes within a minute back off exponentially up to 5 s, so a crash loop
 * (e.g. a broken video) cannot starve the machine. Restarts never stop.
 */
export function restartDelayMs(recentCrashes: readonly number[], now: number): number {
  const count = recentCrashes.filter((at) => now - at < CRASH_WINDOW_MS).length;
  if (count <= 1) return BASE_DELAY_MS;
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (count - 1));
}

/** Keeps only crash timestamps inside the window. */
export function pruneCrashes(recentCrashes: readonly number[], now: number): number[] {
  return recentCrashes.filter((at) => now - at < CRASH_WINDOW_MS);
}
