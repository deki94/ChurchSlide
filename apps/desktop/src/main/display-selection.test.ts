import { describe, expect, it } from 'vitest';
import { planOutputWindows, type DisplayInfo } from './display-selection';

const display = (id: number, x: number, y = 0): DisplayInfo => ({
  id,
  label: `Display ${id}`,
  bounds: { x, y, width: 1920, height: 1080 },
});

describe('planOutputWindows', () => {
  it('uses a windowed output on a single-display laptop', () => {
    const plans = planOutputWindows([display(1, 0)], 1, 1);
    expect(plans).toEqual([{ kind: 'window', bounds: { x: 40, y: 40, width: 640, height: 360 } }]);
  });

  it('puts outputs fullscreen on external displays first, in left-to-right order', () => {
    const plans = planOutputWindows([display(1, 0), display(3, 3840), display(2, 1920)], 1, 2);
    expect(plans.map((plan) => (plan.kind === 'fullscreen' ? plan.display.id : null))).toEqual([
      2, 3,
    ]);
  });

  it('cascades extra outputs as windows on the control display', () => {
    const plans = planOutputWindows([display(1, 1920), display(2, 0)], 1, 3);
    expect(plans[0]).toEqual({ kind: 'fullscreen', display: display(2, 0) });
    expect(plans[1]).toEqual({
      kind: 'window',
      bounds: { x: 1960, y: 40, width: 640, height: 360 },
    });
    expect(plans[2]).toMatchObject({ kind: 'window', bounds: { x: 2020, y: 100 } });
  });

  it('never plans a fullscreen output on the control display', () => {
    const plans = planOutputWindows([display(1, 0)], 1, 4);
    expect(plans.every((plan) => plan.kind === 'window')).toBe(true);
  });
});
