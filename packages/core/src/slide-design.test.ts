import { describe, expect, it } from 'vitest';
import {
  clampBox,
  fillTokens,
  hasLiveTokens,
  newTextObject,
  reorderObject,
  SlideDesignSchema,
  defaultCountdownDesign,
} from './slide-design';

describe('slide design', () => {
  it('fills the live tokens', () => {
    expect(
      fillTokens('Starts in {countdown} · now {clock}', { countdown: '4:59', clock: '9:55' }),
    ).toBe('Starts in 4:59 · now 9:55');
    expect(hasLiveTokens(defaultCountdownDesign({}))).toBe(true);
    expect(
      hasLiveTokens({ background: { color: '#000000' }, objects: [newTextObject('Hi')] }),
    ).toBe(false);
  });

  it('keeps a moved object reachable on the canvas', () => {
    const box = clampBox({ x: 5000, y: -5000, width: 300, height: 100 });
    expect(box.x).toBe(1880);
    expect(box.y).toBe(-60);
  });

  it('reorders objects front and back', () => {
    const a = newTextObject('a');
    const b = newTextObject('b');
    const design = { background: { color: '#000000' }, objects: [a, b] };
    expect(reorderObject(design, a.id, 1).objects.map((o) => o.id)).toEqual([b.id, a.id]);
    expect(reorderObject(design, a.id, -1)).toBe(design);
  });

  it('survives saving (schema round trip)', () => {
    const design = defaultCountdownDesign({ label: 'Welcome' });
    expect(SlideDesignSchema.parse(JSON.parse(JSON.stringify(design)))).toEqual(design);
  });
});
