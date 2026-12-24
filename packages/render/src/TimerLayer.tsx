import { useEffect, useState } from 'react';
import {
  formatClock,
  formatCountdown,
  msUntilNextTick,
  secondsLeft,
  type DesignSlideContent,
  type TimerContent,
  type TimerSlideContent,
} from '@churchslide/core';
import { DesignLayer, type TokenValues } from './DesignLayer';

/** Values for {countdown} and {clock} at `nowMs`. */
export function timerValues(timer: TimerContent, nowMs: number): TokenValues {
  return {
    countdown:
      timer.kind === 'countdown'
        ? formatCountdown(secondsLeft(timer.endsAt, nowMs))
        : formatClock(nowMs),
    clock: formatClock(nowMs),
  };
}

/** Redraws at each second boundary (shared by outputs and the editor preview). */
export function useTimerNow(timer: TimerContent): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let handle: ReturnType<typeof setTimeout>;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      // +5 ms so the next draw lands just after the boundary, never just before it.
      handle = setTimeout(tick, msUntilNextTick(timer, current) + 5);
    };
    handle = setTimeout(tick, 0);
    return () => clearTimeout(handle);
  }, [timer]);
  return now;
}

/**
 * Countdown or clock slide. The time is computed here from the system clock and the end time in
 * live state: no per-second IPC, every output shows the same second (R-TIME-3).
 */
export function TimerLayer({
  slide,
  resolveMediaUrl,
}: {
  slide: TimerSlideContent;
  resolveMediaUrl?: ((mediaId: string) => string) | undefined;
}) {
  const now = useTimerNow(slide.timer);
  const values = timerValues(slide.timer, now);
  return (
    <div
      data-layer="timer"
      data-timer-text={values.countdown}
      style={{ position: 'absolute', inset: 0 }}
    >
      <DesignLayer design={slide.design} values={values} resolveMediaUrl={resolveMediaUrl} />
    </div>
  );
}

const CLOCK: TimerContent = { kind: 'clock' };

/** A slide made in the slide editor; {clock} keeps ticking, {countdown} shows the clock too. */
export function DesignSlideLayer({
  slide,
  resolveMediaUrl,
}: {
  slide: DesignSlideContent;
  resolveMediaUrl?: ((mediaId: string) => string) | undefined;
}) {
  const now = useTimerNow(CLOCK);
  return (
    <DesignLayer
      design={slide.design}
      values={timerValues(CLOCK, now)}
      resolveMediaUrl={resolveMediaUrl}
    />
  );
}
