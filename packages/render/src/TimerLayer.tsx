import { useEffect, useState } from 'react';
import { msUntilNextTick, timerText, type TimerSlideContent } from '@churchslide/core';
import { textCss } from './TextLayer';

/** Size of the time on the 1920×1080 canvas; the label is smaller above it. */
const TIME_SIZE = 300;
const LABEL_SIZE = 96;

/**
 * Countdown or clock. The time is computed here from the system clock and the end time in live
 * state, redrawn at each second boundary: no per-second IPC, every output shows the same second
 * (R-TIME-3). Uses the theme's font, colour, outline and shadow.
 */
export function TimerLayer({ slide }: { slide: TimerSlideContent }) {
  const { timer, style } = slide;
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

  const text = timerText(timer, now);
  const base = textCss(style.text);
  return (
    <div
      data-layer="timer"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 24,
      }}
    >
      {style.background.kind === 'color' && (
        <div style={{ position: 'absolute', inset: 0, background: style.background.color }} />
      )}
      {timer.label && (
        <p
          data-timer-label=""
          style={{ ...base, position: 'relative', fontSize: LABEL_SIZE, textAlign: 'center' }}
        >
          {timer.label}
        </p>
      )}
      <p
        data-timer-text={text}
        style={{
          ...base,
          position: 'relative',
          fontSize: TIME_SIZE,
          lineHeight: 1,
          textAlign: 'center',
          textTransform: 'none',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {text}
      </p>
    </div>
  );
}
