import { z } from 'zod';

/**
 * What a timer slide shows. Countdowns carry the absolute end time (epoch ms), so every output
 * computes the remaining time from the system clock and all screens show the same second
 * (R-TIME-3, ARCHITECTURE §5 "Timers render locally").
 */
const timerText = {
  /** Shown above the time. */
  label: z.string().max(100).optional(),
  /** Shown under the time (several lines allowed). */
  textBelow: z.string().max(500).optional(),
  /** Height of the time digits on the 1920×1080 canvas. */
  timeSize: z.number().int().min(80).max(600).optional(),
};

export const TimerContentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('countdown'), endsAt: z.number().int().min(0), ...timerText }),
  z.object({ kind: z.literal('clock'), ...timerText }),
]);

/** Default size of the time digits. */
export const DEFAULT_TIME_SIZE = 300;
export type TimerContent = z.infer<typeof TimerContentSchema>;

export const TIME_OF_DAY = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/**
 * End time for "count down to HH:MM": the next time the clock shows it. A time that has already
 * passed today means the same time tomorrow (Deki, 2026-12-24).
 */
export function resolveTimeOfDay(time: string, nowMs: number): number | null {
  const match = TIME_OF_DAY.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const target = new Date(nowMs);
  target.setHours(hours, minutes, 0, 0);
  if (target.getTime() <= nowMs) {
    // setDate keeps the wall-clock time across a DST change.
    target.setDate(target.getDate() + 1);
    target.setHours(hours, minutes, 0, 0);
  }
  return target.getTime();
}

/** Whole seconds left, rounded up (shows 0:01 until the very end), never below 0. */
export function secondsLeft(endsAt: number, nowMs: number): number {
  return Math.max(0, Math.ceil((endsAt - nowMs) / 1000));
}

/** "4:05", "12:00", "1:02:03". */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

/** 24-hour wall clock "9:41" (seconds optional). */
export function formatClock(nowMs: number, withSeconds = false): string {
  const date = new Date(nowMs);
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return withSeconds ? `${date.getHours()}:${minutes}:${seconds}` : `${date.getHours()}:${minutes}`;
}

/** The text a timer shows at `nowMs`. */
export function timerDisplay(timer: TimerContent, nowMs: number): string {
  return timer.kind === 'clock'
    ? formatClock(nowMs)
    : formatCountdown(secondsLeft(timer.endsAt, nowMs));
}

/** Milliseconds until the shown text can change next (for scheduling the next redraw). */
export function msUntilNextTick(timer: TimerContent, nowMs: number): number {
  if (timer.kind === 'countdown') {
    const left = timer.endsAt - nowMs;
    if (left <= 0) return 1000;
    const rest = left % 1000;
    return rest === 0 ? 1000 : rest;
  }
  return 1000 - (nowMs % 1000);
}
