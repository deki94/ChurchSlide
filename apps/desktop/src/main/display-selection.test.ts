import { describe, expect, it } from 'vitest';
import { pickOutputDisplay, type DisplayInfo } from './display-selection';

const display = (id: number, x: number, y = 0): DisplayInfo => ({
  id,
  label: `Display ${id}`,
  bounds: { x, y, width: 1920, height: 1080 },
});

describe('pickOutputDisplay', () => {
  it('returns null when only the control display exists', () => {
    expect(pickOutputDisplay([display(1, 0)], 1)).toBeNull();
  });

  it('never picks the control display', () => {
    expect(pickOutputDisplay([display(1, 0), display(2, 1920)], 1)?.id).toBe(2);
    expect(pickOutputDisplay([display(1, 0), display(2, 1920)], 2)?.id).toBe(1);
  });

  it('picks the left-most non-control display for a stable choice', () => {
    const displays = [display(1, 0), display(3, 3840), display(2, 1920)];
    expect(pickOutputDisplay(displays, 1)?.id).toBe(2);
  });
});
