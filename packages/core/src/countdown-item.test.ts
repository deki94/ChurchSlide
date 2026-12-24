import { describe, expect, it } from 'vitest';
import { applyCommand, initialLiveState } from './live-state';
import { addItem, createPlaylist, type PlaylistItem } from './playlist';
import {
  countdownItemCommand,
  countdownTitle,
  crossItemCommand,
  showItemCommand,
  type ItemContext,
} from './playlist-navigation';
import { DEFAULT_SLIDE_STYLE } from './theme';
import { newImageObject, newTextObject, type SlideDesign } from './slide-design';

type CountdownItem = Extract<PlaylistItem, { kind: 'countdown' }>;

const nowMs = new Date(2026, 11, 27, 9, 50).getTime();
let playlist = createPlaylist('Sunday', new Date(0));
playlist = addItem(playlist, {
  kind: 'countdown',
  mode: 'untilTime',
  target: '10:00',
  onEnd: 'next',
});
playlist = addItem(playlist, { kind: 'slides', title: 'Welcome', slides: [{ text: 'Hello' }] });
const [countdown, welcome] = playlist.items as [CountdownItem, PlaylistItem];

const context: ItemContext = {
  items: playlist.items,
  songs: new Map(),
  styleFor: () => DEFAULT_SLIDE_STYLE,
  now: () => nowMs,
};

const item = (changes: Partial<CountdownItem>): CountdownItem => ({ ...countdown, ...changes });

describe('countdown items', () => {
  it('counts to the clock time and goes live as a timer', () => {
    const show = countdownItemCommand(countdown, context);
    expect(show?.source).toMatchObject({
      kind: 'timer',
      title: 'Countdown to 10:00',
      itemId: countdown.id,
      onEnd: 'next',
      timer: { kind: 'countdown', endsAt: new Date(2026, 11, 27, 10, 0).getTime() },
    });
    const state = applyCommand(initialLiveState, show ?? { type: 'presentation.next' });
    expect(state.layers.slide).toMatchObject({ kind: 'timer' });
    expect(state.presentation?.source.itemId).toBe(countdown.id);
  });

  it('counts a duration from the moment it starts', () => {
    const show = countdownItemCommand(item({ mode: 'duration', target: '300' }), context);
    expect(show?.source).toMatchObject({ timer: { endsAt: nowMs + 300_000 } });
    expect(show?.source.title).toBe('Countdown 5 min');
  });

  it('shows a clock that never ends', () => {
    const show = countdownItemCommand(item({ mode: 'clock', target: '', label: 'Welcome' }), {
      ...context,
    });
    expect(show?.source).toMatchObject({
      title: 'Welcome',
      onEnd: 'hold',
      timer: { kind: 'clock' },
    });
  });

  it('refuses invalid times instead of showing nonsense', () => {
    expect(countdownItemCommand(item({ target: '25:00' }), context)).toBeNull();
    expect(countdownItemCommand(item({ mode: 'duration', target: '0' }), context)).toBeNull();
    expect(countdownItemCommand(item({ mode: 'duration', target: 'abc' }), context)).toBeNull();
  });

  it('uses the label as title', () => {
    expect(countdownTitle(item({ label: ' Service starts in ' }))).toBe('Service starts in');
  });

  it('Next goes from the countdown to the following item', () => {
    const state = applyCommand(
      initialLiveState,
      showItemCommand(countdown, context, 'first') ?? {
        type: 'presentation.next',
      },
    );
    const next = crossItemCommand(
      { type: 'presentation.next' },
      { presentation: state.presentation, slideVisible: true },
      context,
    );
    expect(next).toMatchObject({ type: 'presentation.show', source: { itemId: welcome.id } });
  });
});

describe('countdown after a crash', () => {
  it('resumes with the same end time', async () => {
    const { toRecoverySnapshot, commandsFromSnapshot, RecoverySnapshotSchema } =
      await import('./recovery');
    const show = countdownItemCommand(countdown, context);
    const state = applyCommand(initialLiveState, show ?? { type: 'presentation.next' });
    const snapshot = RecoverySnapshotSchema.parse(
      JSON.parse(JSON.stringify(toRecoverySnapshot(state, () => null, new Date(nowMs)))),
    );
    const restored = commandsFromSnapshot(snapshot, (path) => path).reduce(
      applyCommand,
      initialLiveState,
    );
    expect(restored.layers.slide).toEqual(state.layers.slide);
  });
});

describe('countdown design', () => {
  it('starts with a default design: label and the live time', () => {
    const show = countdownItemCommand(item({ label: 'Service starts in' }), context);
    const source = show?.source;
    if (source?.kind !== 'timer') throw new Error('not a timer');
    expect(source.design.objects.map((o) => (o.kind === 'text' ? o.text : o.kind))).toEqual([
      'Service starts in',
      '{countdown}',
    ]);
  });

  it('carries its own objects and leaves out missing pictures', () => {
    const design: SlideDesign = {
      background: { color: '#112233', imageId: 'gone' },
      objects: [
        newTextObject('Welcome {countdown}'),
        newImageObject('pic'),
        newImageObject('gone'),
      ],
    };
    const media = new Map([
      ['pic', { kind: 'image' as const, fileName: 'a.png', status: 'ok' as const }],
    ]);
    const show = countdownItemCommand(item({ design }), { ...context, media });
    const state = applyCommand(initialLiveState, show ?? { type: 'presentation.next' });
    const slide = state.layers.slide;
    if (slide?.kind !== 'timer') throw new Error('not a timer');
    expect(slide.design.background).toEqual({ color: '#112233' });
    expect(slide.design.objects.map((o) => o.kind)).toEqual(['text', 'image']);
  });
});
