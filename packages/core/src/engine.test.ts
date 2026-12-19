import { describe, expect, it, vi } from 'vitest';
import { Engine } from './engine';

describe('Engine', () => {
  it('applies a valid command and notifies subscribers', () => {
    const engine = new Engine();
    const listener = vi.fn();
    engine.subscribe(listener);

    const result = engine.dispatch({ type: 'slide.showText', text: 'Hello' }, 'test');

    expect(result.ok).toBe(true);
    expect(engine.getState().layers.slide).toMatchObject({ kind: 'text', text: 'Hello' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid input without changing state or throwing', () => {
    const engine = new Engine();
    const listener = vi.fn();
    engine.subscribe(listener);

    const invalid = [
      null,
      42,
      { type: 'unknown' },
      { type: 'slide.showText' },
      { type: 'background.set', background: { kind: 'color', color: 'red' } },
      { type: 'background.set', background: { kind: 'video', mediaId: '', loop: true } },
    ];
    for (const bad of invalid) {
      const result = engine.dispatch(bad, 'test');
      expect(result.ok).toBe(false);
    }
    expect(engine.getState().revision).toBe(0);
    expect(listener).not.toHaveBeenCalled();
  });

  it('does not notify when a command changes nothing', () => {
    const engine = new Engine();
    const listener = vi.fn();
    engine.subscribe(listener);
    engine.dispatch({ type: 'layer.clear', layer: 'all' }, 'test');
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps notifying other listeners when one throws', () => {
    const onListenerError = vi.fn();
    const engine = new Engine({ onListenerError });
    const good = vi.fn();
    engine.subscribe(() => {
      throw new Error('window destroyed');
    });
    engine.subscribe(good);

    engine.dispatch({ type: 'slide.showText', text: 'Hi' }, 'test');

    expect(good).toHaveBeenCalledTimes(1);
    expect(onListenerError).toHaveBeenCalledWith(expect.any(Error));
  });

  it('stops notifying after unsubscribe', () => {
    const engine = new Engine();
    const listener = vi.fn();
    const unsubscribe = engine.subscribe(listener);
    unsubscribe();
    engine.dispatch({ type: 'slide.showText', text: 'Hi' }, 'test');
    expect(listener).not.toHaveBeenCalled();
  });

  it('emits accepted, rejected and changed events in order', () => {
    const events: string[] = [];
    const engine = new Engine({ now: () => 1234 });
    engine.onEvent((event) => events.push(event.type));

    engine.dispatch({ type: 'layer.clear', layer: 'slide' }, 'keyboard'); // accepted, no change
    engine.dispatch({ type: 'slide.showText', text: 'Hi' }, 'control-ui');
    engine.dispatch({ type: 'nope' }, 'api');

    expect(events).toEqual([
      'command.accepted',
      'command.accepted',
      'live.changed',
      'command.rejected',
    ]);
  });

  it('includes source, time and command in accepted events', () => {
    const listener = vi.fn();
    const engine = new Engine({ now: () => 1234 });
    engine.onEvent(listener);
    engine.dispatch({ type: 'layer.clear', layer: 'slide' }, 'keyboard');
    expect(listener).toHaveBeenCalledWith({
      type: 'command.accepted',
      at: 1234,
      source: 'keyboard',
      command: { type: 'layer.clear', layer: 'slide' },
    });
  });
});
