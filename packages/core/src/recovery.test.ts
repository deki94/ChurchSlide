import { describe, expect, it } from 'vitest';
import { applyCommand, initialLiveState, type LiveState } from './live-state';
import {
  commandsFromSnapshot,
  isEmptySnapshot,
  RecoverySnapshotSchema,
  toRecoverySnapshot,
} from './recovery';

const now = new Date('2026-12-19T10:00:00Z');

function build(): LiveState {
  let state = applyCommand(initialLiveState, {
    type: 'background.set',
    background: { kind: 'video', mediaId: 'm1', loop: true },
  });
  state = applyCommand(state, { type: 'slide.showText', text: 'Amazing grace' });
  return applyCommand(state, { type: 'screen.setMode', mode: 'black' });
}

describe('recovery snapshot', () => {
  it('stores media by path and is valid against its schema', () => {
    const snapshot = toRecoverySnapshot(
      build(),
      (id) => (id === 'm1' ? 'C:\\Media\\loop.mp4' : null),
      now,
    );
    expect(snapshot).toMatchObject({
      version: 1,
      savedAt: '2026-12-19T10:00:00.000Z',
      screenMode: 'black',
      slideText: 'Amazing grace',
      presentation: null,
      background: { kind: 'video', path: 'C:\\Media\\loop.mp4', loop: true },
    });
    expect(RecoverySnapshotSchema.parse(snapshot)).toEqual(snapshot);
  });

  it('drops media whose path is unknown', () => {
    const snapshot = toRecoverySnapshot(build(), () => null, now);
    expect(snapshot.background).toBeNull();
  });

  it('round-trips: replaying the commands restores the same visible state', () => {
    const original = build();
    const snapshot = toRecoverySnapshot(original, () => 'C:\\Media\\loop.mp4', now);
    let restored = initialLiveState;
    for (const command of commandsFromSnapshot(snapshot, () => 'new-id')) {
      restored = applyCommand(restored, command);
    }
    expect(restored.layers.slide).toEqual(original.layers.slide);
    expect(restored.layers.background).toEqual({ kind: 'video', mediaId: 'new-id', loop: true });
    expect(restored.screenMode).toBe('black');
  });

  it('recognizes an empty snapshot', () => {
    expect(isEmptySnapshot(toRecoverySnapshot(initialLiveState, () => null, now))).toBe(true);
    expect(isEmptySnapshot(toRecoverySnapshot(build(), () => null, now))).toBe(false);
  });
});

describe('recovery of a live item', () => {
  it('restores the live song and cursor, also when its text was cleared', () => {
    const source = { kind: 'song', id: 's', title: 'Song' } as const;
    const slides = [
      { label: 'V1', text: 'one' },
      { label: 'C', text: 'two' },
    ];
    for (const clear of [false, true]) {
      let state = applyCommand(initialLiveState, {
        type: 'presentation.show',
        source,
        slides,
        index: 1,
      });
      if (clear) state = applyCommand(state, { type: 'layer.clear', layer: 'slide' });
      const snapshot = toRecoverySnapshot(state, () => null, new Date(0));
      expect(isEmptySnapshot(snapshot)).toBe(false);
      const restored = commandsFromSnapshot(
        RecoverySnapshotSchema.parse(JSON.parse(JSON.stringify(snapshot))),
        (path) => path,
      ).reduce(applyCommand, initialLiveState);
      expect(restored.presentation?.index).toBe(1);
      if (clear) expect(restored.layers.slide).toBeNull();
      else expect(restored.layers.slide).toMatchObject({ kind: 'text', text: 'two' });
    }
  });

  it('reads files written before 3.5 (no presentation field)', () => {
    const old = {
      version: 1,
      savedAt: 'x',
      screenMode: 'normal',
      slideText: 'hi',
      background: null,
    };
    expect(RecoverySnapshotSchema.safeParse(old).success).toBe(true);
  });
});

describe('recovery of an image background', () => {
  it('saves the image by path and restores it', () => {
    const state = applyCommand(initialLiveState, {
      type: 'background.set',
      background: { kind: 'image', mediaId: 'img' },
    });
    const snapshot = toRecoverySnapshot(state, (id) => (id === 'img' ? 'C:\\pic.jpg' : null), now);
    expect(snapshot.background).toEqual({ kind: 'image', path: 'C:\\pic.jpg' });
    const restored = commandsFromSnapshot(snapshot, () => 'new-id').reduce(
      applyCommand,
      initialLiveState,
    );
    expect(restored.layers.background).toEqual({ kind: 'image', mediaId: 'new-id' });
  });
});
