import { describe, expect, it } from 'vitest';
import { estimatePosition } from './use-video-clock';

const video = (playing: boolean, loop = false) => ({
  loop,
  playback: { playing, positionMs: 1000, sync: 1 },
});
const anchor = { positionMs: 1000, at: 0 };

describe('estimatePosition', () => {
  it('runs on from the last play/seek while playing', () => {
    expect(estimatePosition(video(true), anchor, 500, 10_000)).toEqual({
      positionMs: 1500,
      durationMs: 10_000,
      ended: false,
    });
  });
  it('stays put while paused', () => {
    expect(estimatePosition(video(false), anchor, 5000, 10_000).positionMs).toBe(1000);
  });
  it('ends a video that does not repeat', () => {
    expect(estimatePosition(video(true), anchor, 9500, 10_000)).toEqual({
      positionMs: 10_000,
      durationMs: 10_000,
      ended: true,
    });
  });
  it('wraps around a repeating video', () => {
    const clock = estimatePosition(video(true, true), anchor, 9500, 10_000);
    expect(clock.positionMs).toBe(500);
    expect(clock.ended).toBe(false);
  });
});
