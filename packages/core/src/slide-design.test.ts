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

describe('designed text slides', () => {
  it('turn a theme slide into objects and back to plain text', async () => {
    const { DEFAULT_SLIDE_STYLE } = await import('./theme');
    const { designFromSlide, designText } = await import('./slide-design');
    const design = designFromSlide(
      { text: 'Youth night\nFriday', imageId: 'pic' },
      DEFAULT_SLIDE_STYLE,
    );
    expect(design.background.imageId).toBe('pic');
    expect(design.objects).toHaveLength(1);
    expect(designText(design)).toBe('Youth night\nFriday');
  });

  it('go live as a design and resume after a crash', async () => {
    const { DEFAULT_SLIDE_STYLE } = await import('./theme');
    const { applyCommand, initialLiveState } = await import('./live-state');
    const { slidesItemCommand } = await import('./playlist-navigation');
    const { toRecoverySnapshot, commandsFromSnapshot } = await import('./recovery');
    const design = { background: { color: '#123456' }, objects: [newTextObject('Hello')] };
    const show = slidesItemCommand(
      { id: 'i', kind: 'slides', title: 'News', slides: [{ text: 'Hello', design }] },
      { styleFor: () => DEFAULT_SLIDE_STYLE },
    );
    const state = applyCommand(initialLiveState, show ?? { type: 'presentation.next' });
    expect(state.layers.slide).toEqual({ kind: 'design', design });
    const snapshot = JSON.parse(JSON.stringify(toRecoverySnapshot(state, () => null, new Date(0))));
    const restored = commandsFromSnapshot(snapshot, (p) => p).reduce(
      applyCommand,
      initialLiveState,
    );
    expect(restored.layers.slide).toEqual(state.layers.slide);
  });
});
