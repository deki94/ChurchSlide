import { describe, expect, it } from 'vitest';
import {
  formatClock,
  formatCountdown,
  msUntilNextTick,
  resolveTimeOfDay,
  secondsLeft,
  timerDisplay,
} from './timer';

const at = (h: number, m: number, s = 0, ms = 0) => new Date(2026, 11, 27, h, m, s, ms).getTime();

describe('resolveTimeOfDay', () => {
  it('counts to a time later today', () => {
    expect(resolveTimeOfDay('10:00', at(9, 41, 12))).toBe(at(10, 0));
    expect(resolveTimeOfDay(' 9:30 ', at(9, 0))).toBe(at(9, 30));
  });

  it('uses tomorrow for a time that has already passed today', () => {
    const tomorrow = new Date(2026, 11, 28, 10, 0).getTime();
    expect(resolveTimeOfDay('10:00', at(10, 5))).toBe(tomorrow);
    expect(resolveTimeOfDay('10:00', at(12, 23))).toBe(tomorrow);
    expect(resolveTimeOfDay('10:00', at(10, 0))).toBe(tomorrow);
  });

  it('rolls over midnight', () => {
    expect(resolveTimeOfDay('00:10', at(23, 50))).toBe(new Date(2026, 11, 28, 0, 10).getTime());
    expect(resolveTimeOfDay('23:50', at(0, 10))).toBe(at(23, 50));
  });

  it('rejects invalid times', () => {
    for (const time of ['', '24:00', '10:60', '10', 'ten', '10:5']) {
      expect(resolveTimeOfDay(time, at(9, 0))).toBeNull();
    }
  });
});

describe('countdown text', () => {
  it('rounds up so 0:00 appears exactly at the end', () => {
    const end = at(10, 0);
    expect(secondsLeft(end, end - 1)).toBe(1);
    expect(secondsLeft(end, end - 1000)).toBe(1);
    expect(secondsLeft(end, end - 1001)).toBe(2);
    expect(secondsLeft(end, end)).toBe(0);
    expect(secondsLeft(end, end + 5000)).toBe(0);
  });

  it('formats minutes and hours', () => {
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(65)).toBe('1:05');
    expect(formatCountdown(12 * 60)).toBe('12:00');
    expect(formatCountdown(3723)).toBe('1:02:03');
  });

  it('shows the same text for the same moment (outputs stay in sync)', () => {
    const timer = { kind: 'countdown' as const, endsAt: at(10, 0) };
    expect(timerDisplay(timer, at(9, 55, 0, 1))).toBe('5:00');
    expect(timerDisplay(timer, at(9, 55, 0, 999))).toBe('5:00');
    expect(timerDisplay(timer, at(9, 55, 1))).toBe('4:59');
  });

  it('formats the clock', () => {
    expect(formatClock(at(9, 5, 7))).toBe('9:05');
    expect(formatClock(at(21, 5, 7), true)).toBe('21:05:07');
    expect(timerDisplay({ kind: 'clock' }, at(14, 30))).toBe('14:30');
  });

  it('schedules the next redraw at the second boundary', () => {
    const timer = { kind: 'countdown' as const, endsAt: at(10, 0) };
    expect(msUntilNextTick(timer, at(9, 59, 58, 300))).toBe(700);
    expect(msUntilNextTick(timer, at(9, 59, 58))).toBe(1000);
    expect(msUntilNextTick({ kind: 'clock' }, at(9, 0, 0, 250))).toBe(750);
  });
});
