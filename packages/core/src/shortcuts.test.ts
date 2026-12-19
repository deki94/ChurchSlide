import { describe, expect, it } from 'vitest';
import { applyCommand, initialLiveState } from './live-state';
import { commandForKey, type KeyPress } from './shortcuts';

const press = (key: string, overrides: Partial<KeyPress> = {}): KeyPress => ({
  key,
  ctrl: false,
  alt: false,
  shift: false,
  meta: false,
  inTextField: false,
  ...overrides,
});

describe('commandForKey', () => {
  it('maps function keys to clear commands', () => {
    expect(commandForKey(press('F1'), initialLiveState)).toEqual({
      type: 'layer.clear',
      layer: 'slide',
    });
    expect(commandForKey(press('F2'), initialLiveState)).toEqual({
      type: 'layer.clear',
      layer: 'background',
    });
    expect(commandForKey(press('F3'), initialLiveState)).toEqual({
      type: 'layer.clear',
      layer: 'all',
    });
  });

  it('toggles black and logo based on the current mode', () => {
    expect(commandForKey(press('b'), initialLiveState)).toEqual({
      type: 'screen.setMode',
      mode: 'black',
    });
    const black = applyCommand(initialLiveState, { type: 'screen.setMode', mode: 'black' });
    expect(commandForKey(press('B', { shift: true }), black)).toEqual({
      type: 'screen.setMode',
      mode: 'normal',
    });
    expect(commandForKey(press('F5'), black)).toEqual({ type: 'screen.setMode', mode: 'logo' });
  });

  it('ignores letters while typing, but function keys still work', () => {
    expect(commandForKey(press('b', { inTextField: true }), initialLiveState)).toBeNull();
    expect(commandForKey(press('F4', { inTextField: true }), initialLiveState)).toEqual({
      type: 'screen.setMode',
      mode: 'black',
    });
  });

  it('ignores combinations with Ctrl/Alt/Meta and unknown keys', () => {
    expect(commandForKey(press('b', { ctrl: true }), initialLiveState)).toBeNull();
    expect(commandForKey(press('F1', { alt: true }), initialLiveState)).toBeNull();
    expect(commandForKey(press('x'), initialLiveState)).toBeNull();
    expect(commandForKey(press('F12'), initialLiveState)).toBeNull();
  });
});
