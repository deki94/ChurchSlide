import { describe, expect, it } from 'vitest';
import { CommandSchema } from './commands';
import { applyCommand, initialLiveState } from './live-state';
import {
  addItem,
  createPlaylist,
  PlaylistSchema,
  textToSlides,
  type PlaylistItem,
} from './playlist';
import { showItemCommand, type ItemContext } from './playlist-navigation';
import { commandsFromSnapshot, toRecoverySnapshot } from './recovery';
import { DEFAULT_SLIDE_STYLE } from './theme';

const now = new Date(0);
let playlist = createPlaylist('Sunday', now);
playlist = addItem(playlist, {
  kind: 'slides',
  title: 'Announcements',
  slides: [
    { text: 'Youth night Friday 18:00' },
    { text: '' },
    { text: '', imageId: 'poster' },
    { text: 'Gone', imageId: 'gone' },
    { text: '', imageId: 'clip' },
  ],
});
const [item] = playlist.items as [PlaylistItem];

const context: ItemContext = {
  items: playlist.items,
  songs: new Map(),
  styleFor: () => DEFAULT_SLIDE_STYLE,
  media: new Map([
    ['poster', { kind: 'image', fileName: 'poster.jpg', status: 'ok' }],
    ['gone', { kind: 'image', fileName: 'gone.jpg', status: 'missing' }],
    ['clip', { kind: 'video', fileName: 'clip.mp4', status: 'ok' }],
  ]),
};

describe('announcement slides (6.4)', () => {
  it('are stored with the service', () => {
    expect(PlaylistSchema.parse(playlist)).toEqual(playlist);
  });

  it('skip empty slides and leave out pictures that cannot be shown', () => {
    const show = showItemCommand(item, context, 'first');
    expect(show && CommandSchema.parse(show)).toMatchObject({
      type: 'presentation.show',
      source: { kind: 'slides', title: 'Announcements', itemId: item.id },
      slides: [
        { label: 'Slide 1', text: 'Youth night Friday 18:00' },
        { label: 'Slide 3', text: '', imageId: 'poster' },
        { label: 'Slide 4', text: 'Gone' },
      ],
      index: 0,
    });
    if (show?.type !== 'presentation.show') throw new Error('expected show');
    expect(show.slides[2]).not.toHaveProperty('imageId');
    expect(showItemCommand(item, context, 'last')).toMatchObject({ index: 2 });
  });

  it('a picture slide goes live with its picture, and survives a crash', () => {
    const show = showItemCommand(item, context, 'first');
    if (!show) throw new Error('expected show');
    let state = applyCommand(initialLiveState, show);
    state = applyCommand(state, { type: 'presentation.next' });
    expect(state.layers.slide).toMatchObject({ kind: 'text', text: '', imageId: 'poster' });

    const commands = commandsFromSnapshot(
      toRecoverySnapshot(state, () => null, now),
      (p) => p,
    );
    let restored = initialLiveState;
    for (const command of commands) restored = applyCommand(restored, command);
    expect(restored.layers.slide).toMatchObject({ imageId: 'poster' });
  });

  it('an item with nothing to show is skipped', () => {
    const empty = { ...item, slides: [{ text: '  ' }] } as PlaylistItem;
    expect(showItemCommand(empty, context, 'first')).toBeNull();
  });
});

describe('textToSlides', () => {
  it('starts a new slide at every empty line', () => {
    expect(textToSlides('Welcome!\nPlease sit\n\n\nPrayer meeting  \r\nWednesday\n \n')).toEqual([
      { text: 'Welcome!\nPlease sit' },
      { text: 'Prayer meeting\nWednesday' },
    ]);
    expect(textToSlides('  \n\n')).toEqual([]);
  });
});
