import { describe, expect, it } from 'vitest';
import { applyCommand, initialLiveState } from './live-state';
import { commandsFromSnapshot, RecoverySnapshotSchema, toRecoverySnapshot } from './recovery';
import { DEFAULT_SLIDE_STYLE, SlideStyleSchema, type SlideStyle } from './theme';
import type { LiveState, TextSlideContent } from './live-state';

function textOf(state: LiveState): TextSlideContent {
  const slide = state.layers.slide;
  if (slide?.kind !== 'text') throw new Error('expected a text slide');
  return slide;
}

const big: SlideStyle = {
  ...DEFAULT_SLIDE_STYLE,
  text: { ...DEFAULT_SLIDE_STYLE.text, fontSize: 120, color: '#ffee00' },
};

describe('slide style', () => {
  it('the default style is valid', () => {
    expect(SlideStyleSchema.safeParse(DEFAULT_SLIDE_STYLE).success).toBe(true);
  });

  it('rejects a text box outside the screen and min size above size', () => {
    expect(
      SlideStyleSchema.safeParse({
        ...DEFAULT_SLIDE_STYLE,
        textBox: { x: 1000, y: 0, width: 1000, height: 500 },
      }).success,
    ).toBe(false);
    expect(
      SlideStyleSchema.safeParse({
        ...DEFAULT_SLIDE_STYLE,
        text: { ...DEFAULT_SLIDE_STYLE.text, minFontSize: 200 },
      }).success,
    ).toBe(false);
  });

  it('free text uses the default style unless one is given', () => {
    const plain = applyCommand(initialLiveState, { type: 'slide.showText', text: 'a' });
    expect(textOf(plain).style).toEqual(DEFAULT_SLIDE_STYLE);
    const styled = applyCommand(plain, { type: 'slide.showText', text: 'a', style: big });
    expect(styled).not.toBe(plain);
    expect(textOf(styled).style.text.fontSize).toBe(120);
  });

  it('a presentation keeps its style while moving through slides', () => {
    let state = applyCommand(initialLiveState, {
      type: 'presentation.show',
      source: { kind: 'song', id: 's', title: 'S' },
      slides: [
        { label: 'V1', text: 'one' },
        { label: 'V2', text: 'two' },
      ],
      index: 0,
      style: big,
    });
    state = applyCommand(state, { type: 'presentation.next' });
    expect(textOf(state).style).toEqual(big);
  });

  it('recovery keeps the style of free text and of a presentation', () => {
    for (const state of [
      applyCommand(initialLiveState, { type: 'slide.showText', text: 'x', style: big }),
      applyCommand(initialLiveState, {
        type: 'presentation.show',
        source: { kind: 'song', id: 's', title: 'S' },
        slides: [{ label: 'V1', text: 'x' }],
        index: 0,
        style: big,
      }),
    ]) {
      const snapshot = RecoverySnapshotSchema.parse(
        JSON.parse(JSON.stringify(toRecoverySnapshot(state, () => null, new Date(0)))),
      );
      const restored = commandsFromSnapshot(snapshot, (p) => p).reduce(
        applyCommand,
        initialLiveState,
      );
      expect(textOf(restored).style).toEqual(big);
    }
  });
});
