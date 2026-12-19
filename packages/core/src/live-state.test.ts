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

  it('is a no-op when clearing an already empty layer', () => {
    expect(applyCommand(initialLiveState, { type: 'layer.clear', layer: 'all' })).toBe(
      initialLiveState,
    );
  });
});
