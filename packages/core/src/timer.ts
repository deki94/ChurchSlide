import { z } from 'zod';

/**
 * What a timer slide shows. Countdowns carry the absolute end time (epoch ms), so every output
 * computes the remaining time from the system clock and all screens show the same second
 * (R-TIME-3, ARCHITECTURE §5 "Timers render locally").
 */
export const TimerContentSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('countdown'),
    endsAt: z.number().int().min(0),
    label: z.string().max(100).optional(),
  }),
  z.object({ kind: z.literal('clock'), label: z.string().max(100).optional() }),
]);
export type TimerContent = z.infer<typeof TimerContentSchema>;

export const TIME_OF_DAY = /^([01]?\d|2[0-3]):([0-5]\d)$/;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * End time for "count down to HH:MM": the occurrence of that time nearest to now (within
 * 12 hours either way). A time a little in the past stays today, so the countdown shows 0:00
 * instead of jumping to tomorrow; 00:10 asked at 23:50 is tomorrow.
 */
export function resolveTimeOfDay(time: string, nowMs: number): number | null {
  const match = TIME_OF_DAY.exec(time.trim());
  if (!match) return null;
  const now = new Date(nowMs);
  const target = new Date(nowMs);
  target.setHours(Number(match[1]), Number(match[2]), 0, 0);
  let endsAt = target.getTime();
  if (endsAt - now.getTime() < -12 * HOUR) endsAt += DAY;
  else if (endsAt - now.getTime() > 12 * HOUR) endsAt -= DAY;
  // setHours keeps local time across DST changes; re-apply the wall-clock time after shifting.
  const shifted = new Date(endsAt);
  shifted.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return shifted.getTime();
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
export function timerText(timer: TimerContent, nowMs: number): string {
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
