import { describe, expect, it } from 'vitest';
import { DEFAULT_OUTPUT_ADJUSTMENT, type OutputConfig } from '@churchslide/core';
import {
  findDisplay,
  planOutputs,
  samePlacement,
  toDisplayMatch,
  type DisplayInfo,
} from './display-selection';

const display = (
  id: number,
  x: number,
  overrides: Partial<Omit<DisplayInfo, 'id'>> = {},
): DisplayInfo => ({
  id,
  label: `Display ${id}`,
  bounds: { x, y: 0, width: 1920, height: 1080 },
  scaleFactor: 1,
  ...overrides,
});

const output = (id: string, overrides: Partial<OutputConfig> = {}): OutputConfig => ({
  id,
  name: id,
  role: 'main',
  enabled: true,
  display: null,
  adjustment: { ...DEFAULT_OUTPUT_ADJUSTMENT },
  ...overrides,
});

const laptop = display(1, 0, {
  label: 'Built-in',
  scaleFactor: 1.5,
  bounds: { x: 0, y: 0, width: 1280, height: 720 },
});
const projector = display(2, 1280, { label: 'EPSON PJ' });
const tv = display(3, 3200, {
  label: 'LG TV',
  bounds: { x: 3200, y: 0, width: 1366, height: 768 },
});
const production = { windowedFallback: false };
const dev = { windowedFallback: true };

describe('toDisplayMatch', () => {
  it('stores physical resolution and position', () => {
    expect(toDisplayMatch(laptop)).toEqual({
      label: 'Built-in',
      width: 1920,
      height: 1080,
      x: 0,
      y: 0,
    });
  });
});

describe('findDisplay', () => {
  it('finds the same display after its position changed', () => {
    const saved = toDisplayMatch(projector);
    const moved = { ...projector, id: 7, bounds: { ...projector.bounds, x: -1920 } };
    expect(findDisplay(saved, [laptop, moved])?.id).toBe(7);
  });

  it('finds the display by name when its resolution changed', () => {
    const saved = toDisplayMatch(tv);
    const changed = { ...tv, bounds: { ...tv.bounds, width: 1920, height: 1080 } };
    expect(findDisplay(saved, [laptop, changed])?.id).toBe(3);
  });

  it('tells two identical projectors apart by position', () => {
    const left = display(4, 1920, { label: 'EPSON PJ' });
    const right = display(5, 3840, { label: 'EPSON PJ' });
    expect(findDisplay(toDisplayMatch(right), [left, right])?.id).toBe(5);
    expect(findDisplay(toDisplayMatch(left), [right, left])?.id).toBe(4);
  });

  it('does not match an unrelated display', () => {
    expect(findDisplay(toDisplayMatch(tv), [laptop, projector])).toBeUndefined();
  });
});

describe('planOutputs', () => {
  it('assigns an unassigned output to the first external display and reports it', () => {
    const [plan] = planOutputs([output('main')], [laptop, projector, tv], 1, production);
    expect(plan?.placement).toEqual({ kind: 'fullscreen', display: projector });
    expect(plan?.assigned).toEqual(toDisplayMatch(projector));
  });

  it('keeps outputs on their remembered displays, regardless of order', () => {
    const plans = planOutputs(
      [
        output('stage', { display: toDisplayMatch(tv) }),
        output('main', { display: toDisplayMatch(projector) }),
      ],
      [tv, laptop, projector],
      1,
      production,
    );
    expect(
      plans.map((p) => (p.placement.kind === 'fullscreen' ? p.placement.display.id : null)),
    ).toEqual([3, 2]);
    expect(plans.every((p) => p.assigned === undefined)).toBe(true);
  });

  it('remembered outputs win over unassigned ones', () => {
    const plans = planOutputs(
      [output('new'), output('main', { display: toDisplayMatch(projector) })],
      [laptop, projector],
      1,
      production,
    );
    expect(plans[0]).toMatchObject({ status: 'no-display', placement: { kind: 'hidden' } });
    expect(plans[1]).toMatchObject({ status: 'ok' });
  });

  it('hides an output whose display is unplugged in production', () => {
    const [plan] = planOutputs(
      [output('main', { display: toDisplayMatch(projector) })],
      [laptop],
      1,
      production,
    );
    expect(plan).toEqual({ outputId: 'main', placement: { kind: 'hidden' }, status: 'no-display' });
  });

  it('never goes fullscreen on the control display', () => {
    const plans = planOutputs(
      [output('main', { display: toDisplayMatch(projector) }), output('b')],
      [laptop, projector],
      2,
      production,
    );
    expect(plans[0]).toMatchObject({ status: 'no-display' });
    expect(plans[1]?.placement).toEqual({ kind: 'fullscreen', display: laptop });
  });

  it('cascades small windows on the control display in development', () => {
    const plans = planOutputs([output('a'), output('b')], [laptop], 1, dev);
    expect(plans.map((p) => p.placement)).toEqual([
      { kind: 'window', bounds: { x: 40, y: 40, width: 640, height: 360 } },
      { kind: 'window', bounds: { x: 100, y: 100, width: 640, height: 360 } },
    ]);
  });

  it('marks disabled outputs and does not give them a display', () => {
    const plans = planOutputs(
      [output('off', { enabled: false }), output('main')],
      [laptop, projector],
      1,
      production,
    );
    expect(plans[0]).toMatchObject({ status: 'disabled', placement: { kind: 'hidden' } });
    expect(plans[1]?.placement).toEqual({ kind: 'fullscreen', display: projector });
  });
});

describe('samePlacement', () => {
  it('detects moves and scale changes', () => {
    const a = { kind: 'fullscreen', display: projector } as const;
    expect(samePlacement(a, { kind: 'fullscreen', display: { ...projector } })).toBe(true);
    expect(
      samePlacement(a, { kind: 'fullscreen', display: { ...projector, scaleFactor: 1.25 } }),
    ).toBe(false);
    expect(samePlacement(a, { kind: 'hidden' })).toBe(false);
  });
});
