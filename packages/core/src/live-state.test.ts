import { describe, expect, it } from 'vitest';
import { applyCommand, initialLiveState } from './live-state';

describe('applyCommand', () => {
  it('shows text on the slide layer and bumps the revision', () => {
    const next = applyCommand(initialLiveState, { type: 'slide.showText', text: 'Amazing grace' });
    expect(next.layers.slide).toEqual({ kind: 'text', text: 'Amazing grace' });
    expect(next.revision).toBe(1);
  });

  it('returns the same state when the same text is shown again', () => {
    const shown = applyCommand(initialLiveState, { type: 'slide.showText', text: 'A' });
    expect(applyCommand(shown, { type: 'slide.showText', text: 'A' })).toBe(shown);
  });

  it('clears the slide layer with "slide" and "all"', () => {
    const shown = applyCommand(initialLiveState, { type: 'slide.showText', text: 'A' });
    for (const layer of ['slide', 'all'] as const) {
      const cleared = applyCommand(shown, { type: 'layer.clear', layer });
      expect(cleared.layers.slide).toBeNull();
      expect(cleared.revision).toBe(shown.revision + 1);
    }
  });

  it('does not touch the slide layer when another layer is cleared', () => {
    const shown = applyCommand(initialLiveState, { type: 'slide.showText', text: 'A' });
    expect(applyCommand(shown, { type: 'layer.clear', layer: 'background' })).toBe(shown);
  });

  describe('background layer', () => {
    const video = { kind: 'video', mediaId: 'm1', loop: true } as const;

    it('sets a video background independently of the slide', () => {
      const shown = applyCommand(initialLiveState, { type: 'slide.showText', text: 'A' });
      const next = applyCommand(shown, { type: 'background.set', background: video });
      expect(next.layers.background).toEqual(video);
      expect(next.layers.slide).toEqual(shown.layers.slide);
    });

    it('returns the same state when the same background is set again', () => {
      const once = applyCommand(initialLiveState, { type: 'background.set', background: video });
      expect(applyCommand(once, { type: 'background.set', background: { ...video } })).toBe(once);
    });

    it('treats colors case-insensitively', () => {
      const once = applyCommand(initialLiveState, {
        type: 'background.set',
        background: { kind: 'color', color: '#00B140' },
      });
      expect(
        applyCommand(once, {
          type: 'background.set',
          background: { kind: 'color', color: '#00b140' },
        }),
      ).toBe(once);
    });

    it('"Clear text" keeps the background, "background" keeps the text', () => {
      let state = applyCommand(initialLiveState, { type: 'background.set', background: video });
      state = applyCommand(state, { type: 'slide.showText', text: 'A' });

      const textCleared = applyCommand(state, { type: 'layer.clear', layer: 'slide' });
      expect(textCleared.layers).toEqual({ background: video, slide: null });

      const bgCleared = applyCommand(state, { type: 'layer.clear', layer: 'background' });
      expect(bgCleared.layers).toEqual({ background: null, slide: state.layers.slide });
    });

    it('"all" clears every layer in one revision', () => {
      let state = applyCommand(initialLiveState, { type: 'background.set', background: video });
      state = applyCommand(state, { type: 'slide.showText', text: 'A' });
      const cleared = applyCommand(state, { type: 'layer.clear', layer: 'all' });
      expect(cleared.layers).toEqual({ background: null, slide: null });
      expect(cleared.revision).toBe(state.revision + 1);
    });
  });

  it('is a no-op when clearing an already empty layer', () => {
    expect(applyCommand(initialLiveState, { type: 'layer.clear', layer: 'all' })).toBe(
      initialLiveState,
    );
  });
});
