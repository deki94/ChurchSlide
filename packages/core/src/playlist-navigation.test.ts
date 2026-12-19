import { describe, expect, it } from 'vitest';
import { applyCommand, initialLiveState, type LiveState } from './live-state';
import { addItem, createPlaylist, type PlaylistItem } from './playlist';
import {
  adjacentPlayableItem,
  crossItemCommand,
  nextSlidePreview,
  showItemCommand,
  type ItemContext,
} from './playlist-navigation';
import { createSong, type Song } from './song';
import { DEFAULT_SLIDE_STYLE } from './theme';

const now = new Date(0);
const song = (title: string, slides: string[]): Song =>
  createSong({ title, sections: [{ kind: 'verse', label: 'Verse 1', slides }] }, now);

const a = song('A', ['a1', 'a2']);
const empty = song('Empty', []);
const b = song('B', ['b1', 'b2', 'b3']);

let playlist = createPlaylist('Sunday', now);
playlist = addItem(playlist, { kind: 'header', title: 'Worship' });
playlist = addItem(playlist, { kind: 'song', songId: a.id });
playlist = addItem(playlist, { kind: 'header', title: 'Word' });
playlist = addItem(playlist, { kind: 'song', songId: empty.id });
playlist = addItem(playlist, { kind: 'song', songId: b.id });
const items = playlist.items;
const [header, itemA, , itemEmpty, itemB] = items as [
  PlaylistItem,
  PlaylistItem,
  PlaylistItem,
  PlaylistItem,
  PlaylistItem,
];

const context: ItemContext = {
  items,
  songs: new Map([a, empty, b].map((s) => [s.id, s])),
  styleFor: () => DEFAULT_SLIDE_STYLE,
};

const nav = (state: LiveState) => ({
  presentation: state.presentation,
  slideVisible: state.layers.slide !== null,
});
const text = (state: LiveState) =>
  state.layers.slide?.kind === 'text' ? state.layers.slide.text : null;

function liveAt(item: PlaylistItem, at: 'first' | 'last'): LiveState {
  const show = showItemCommand(item, context, at);
  if (!show) throw new Error('not playable');
  return applyCommand(initialLiveState, show);
}

/** Simulates the control window: playlist-aware step first, Engine step otherwise. */
function press(state: LiveState, type: 'presentation.next' | 'presentation.previous'): LiveState {
  const command = { type } as const;
  return applyCommand(state, crossItemCommand(command, nav(state), context) ?? command);
}

describe('playlist navigation', () => {
  it('finds the next playable item, skipping headers', () => {
    expect(adjacentPlayableItem(items, header.id, 1)?.id).toBe(itemA.id);
    expect(adjacentPlayableItem(items, itemA.id, 1)?.id).toBe(itemEmpty.id);
    expect(adjacentPlayableItem(items, itemA.id, -1)).toBeNull();
    expect(adjacentPlayableItem(items, itemB.id, 1)).toBeNull();
  });

  it('Next at the end of a song goes to the first slide of the next song, skipping empty ones', () => {
    let state = liveAt(itemA, 'first');
    state = press(state, 'presentation.next');
    expect(text(state)).toBe('a2');
    state = press(state, 'presentation.next');
    expect(text(state)).toBe('b1');
    expect(state.presentation?.source.itemId).toBe(itemB.id);
  });

  it('Previous at the start of a song goes to the last slide of the previous song', () => {
    const state = press(liveAt(itemB, 'first'), 'presentation.previous');
    expect(text(state)).toBe('a2');
    expect(state.presentation?.source.itemId).toBe(itemA.id);
  });

  it('stays at the end of the service', () => {
    const state = liveAt(itemB, 'last');
    expect(press(state, 'presentation.next')).toBe(state);
  });

  it('after Clear text at the last slide, Next shows that slide again instead of moving on', () => {
    let state = applyCommand(liveAt(itemA, 'last'), { type: 'layer.clear', layer: 'slide' });
    state = press(state, 'presentation.next');
    expect(text(state)).toBe('a2');
  });

  it('songs taken live outside the service do not jump into the service', () => {
    const show = showItemCommand(itemA, context, 'last');
    if (show?.type !== 'presentation.show') throw new Error();
    const { itemId: _dropped, ...source } = show.source;
    const state = applyCommand(initialLiveState, { ...show, source });
    expect(crossItemCommand({ type: 'presentation.next' }, nav(state), context)).toBeNull();
  });

  it('previews the next slide, then the first slide of the next item', () => {
    let state = liveAt(itemA, 'first');
    expect(nextSlidePreview(nav(state), context)).toEqual({
      label: 'Verse 1',
      text: 'a2',
      itemTitle: null,
    });
    state = press(state, 'presentation.next');
    expect(nextSlidePreview(nav(state), context)).toEqual({
      label: 'Verse 1',
      text: 'b1',
      itemTitle: 'B',
    });
    expect(nextSlidePreview(nav(liveAt(itemB, 'last')), context)).toBeNull();
  });
});
