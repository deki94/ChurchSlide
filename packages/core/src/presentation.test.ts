import { describe, expect, it } from 'vitest';
import type { Command } from './commands';
import { applyCommand, initialLiveState, type LiveState } from './live-state';
import { commandForKey, type KeyPress } from './shortcuts';

const source = { kind: 'song', id: 'song-1', title: 'Song' } as const;
const slides = [
  { label: 'Verse 1', text: 'one' },
  { label: 'Chorus', text: 'two' },
  { label: 'Chorus', text: 'two' },
  { label: 'Verse 2', text: 'three' },
];
const run = (commands: Command[], state: LiveState = initialLiveState) =>
  commands.reduce(applyCommand, state);
const text = (state: LiveState) =>
  state.layers.slide?.kind === 'text' ? state.layers.slide.text : null;

describe('presentation (live item with cursor)', () => {
  it('shows the chosen slide and remembers the cursor', () => {
    const state = run([{ type: 'presentation.show', source, slides, index: 1 }]);
    expect(text(state)).toBe('two');
    expect(state.presentation?.index).toBe(1);
    expect(state.presentation?.source.id).toBe('song-1');
  });

  it('next / previous move through slides, including repeated ones, and stop at the ends', () => {
    let state = run([{ type: 'presentation.show', source, slides, index: 0 }]);
    state = run([{ type: 'presentation.next' }], state);
    expect(state.presentation?.index).toBe(1);
    state = run([{ type: 'presentation.next' }], state);
    expect(state.presentation?.index).toBe(2);
    expect(text(state)).toBe('two');
    state = run([{ type: 'presentation.next' }, { type: 'presentation.next' }], state);
    expect(state.presentation?.index).toBe(3);
    const atEnd = run([{ type: 'presentation.next' }], state);
    expect(atEnd).toBe(state);
    state = run([{ type: 'presentation.previous' }], state);
    expect(state.presentation?.index).toBe(2);
  });

  it('goto clamps to the available slides', () => {
    const state = run([
      { type: 'presentation.show', source, slides, index: 0 },
      { type: 'presentation.goto', index: 99 },
    ]);
    expect(state.presentation?.index).toBe(3);
    expect(text(state)).toBe('three');
  });

  it('show clamps a too large index', () => {
    expect(
      run([{ type: 'presentation.show', source, slides, index: 10 }]).presentation?.index,
    ).toBe(3);
  });

  it('next/previous/goto without a live item do nothing', () => {
    expect(run([{ type: 'presentation.next' }])).toBe(initialLiveState);
    expect(run([{ type: 'presentation.goto', index: 1 }])).toBe(initialLiveState);
  });

  it('Clear text keeps the cursor; Next then shows the following slide', () => {
    let state = run([
      { type: 'presentation.show', source, slides, index: 0 },
      { type: 'layer.clear', layer: 'slide' },
    ]);
    expect(text(state)).toBeNull();
    expect(state.presentation?.index).toBe(0);
    state = run([{ type: 'presentation.next' }], state);
    expect(text(state)).toBe('two');
  });

  it('at the last slide after Clear text, Next shows it again', () => {
    const state = run([
      { type: 'presentation.show', source, slides, index: 3 },
      { type: 'layer.clear', layer: 'slide' },
      { type: 'presentation.next' },
    ]);
    expect(text(state)).toBe('three');
  });

  it('moving to another slide leaves Black', () => {
    const state = run([
      { type: 'presentation.show', source, slides, index: 0 },
      { type: 'screen.setMode', mode: 'black' },
      { type: 'presentation.next' },
    ]);
    expect(state.screenMode).toBe('normal');
  });

  it('free text ends the live item', () => {
    const state = run([
      { type: 'presentation.show', source, slides, index: 0 },
      { type: 'slide.showText', text: 'free' },
    ]);
    expect(state.presentation).toBeNull();
    expect(run([{ type: 'presentation.next' }], state)).toBe(state);
  });
});

describe('slide navigation keys', () => {
  const press = (key: string, inTextField = false): KeyPress => ({
    key,
    ctrl: false,
    alt: false,
    shift: false,
    meta: false,
    inTextField,
  });
  it('Space, arrows and Page Up/Down navigate', () => {
    for (const key of [' ', 'ArrowRight', 'PageDown']) {
      expect(commandForKey(press(key), initialLiveState)).toEqual({ type: 'presentation.next' });
    }
    for (const key of ['ArrowLeft', 'PageUp']) {
      expect(commandForKey(press(key), initialLiveState)).toEqual({
        type: 'presentation.previous',
      });
    }
  });
  it('Arrow Up/Down are left to the service order (they change the item, not the slide)', () => {
    expect(commandForKey(press('ArrowUp'), initialLiveState)).toBeNull();
    expect(commandForKey(press('ArrowDown'), initialLiveState)).toBeNull();
  });
  it('they do nothing while typing', () => {
    expect(commandForKey(press(' ', true), initialLiveState)).toBeNull();
    expect(commandForKey(press('ArrowRight', true), initialLiveState)).toBeNull();
  });
});
