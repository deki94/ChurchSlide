import { describe, expect, it } from 'vitest';
import { CommandSchema } from './commands';
import { applyCommand, initialLiveState, type LiveState } from './live-state';
import { addItem, createPlaylist, type PlaylistItem } from './playlist';
import {
  crossItemCommand,
  mediaTitle,
  showItemCommand,
  type ItemContext,
} from './playlist-navigation';
import { commandsFromSnapshot, toRecoverySnapshot } from './recovery';
import { createSong } from './song';
import { DEFAULT_SLIDE_STYLE } from './theme';

const now = new Date(0);
const songA = createSong(
  { title: 'A', sections: [{ kind: 'verse', label: 'Verse 1', slides: ['a1'] }] },
  now,
);

let playlist = createPlaylist('Sunday', now);
playlist = addItem(playlist, { kind: 'song', songId: songA.id });
playlist = addItem(playlist, {
  kind: 'media',
  mediaId: 'clip',
  loop: false,
  autoAdvance: false,
  audio: true,
});
playlist = addItem(playlist, {
  kind: 'media',
  mediaId: 'gone',
  loop: false,
  autoAdvance: false,
  audio: true,
});
const [itemA, itemClip, itemGone] = playlist.items as [PlaylistItem, PlaylistItem, PlaylistItem];

const context: ItemContext = {
  items: playlist.items,
  songs: new Map([[songA.id, songA]]),
  styleFor: () => DEFAULT_SLIDE_STYLE,
  media: new Map([
    ['clip', { kind: 'video', fileName: 'Welcome clip.mp4', status: 'ok' }],
    ['gone', { kind: 'video', fileName: 'gone.mp4', status: 'missing' }],
  ]),
};

function showClip(): LiveState {
  const show = showItemCommand(itemClip, context, 'first');
  if (!show) throw new Error('not playable');
  return applyCommand(initialLiveState, CommandSchema.parse(show));
}

describe('video items (6.3)', () => {
  it('uses the file name without extension as title', () => {
    expect(mediaTitle('Welcome clip.mp4')).toBe('Welcome clip');
    expect(mediaTitle('.hidden')).toBe('.hidden');
  });

  it('takes a video live in front, playing from the start', () => {
    const state = showClip();
    expect(state.layers.slide).toEqual({
      kind: 'video',
      mediaId: 'clip',
      loop: false,
      audio: true,
      playback: { playing: true, positionMs: 0, sync: state.revision },
    });
    expect(state.presentation?.source.itemId).toBe(itemClip.id);
  });

  it('missing files are skipped', () => {
    expect(showItemCommand(itemGone, context, 'first')).toBeNull();
  });

  it('pause, seek and play change playback and bump sync', () => {
    let state = showClip();
    const firstSync = state.layers.slide?.kind === 'video' ? state.layers.slide.playback.sync : -1;
    state = applyCommand(state, { type: 'video.playback', playing: false, positionMs: 5000 });
    const slide = state.layers.slide;
    expect(slide?.kind === 'video' && slide.playback).toEqual({
      playing: false,
      positionMs: 5000,
      sync: state.revision,
    });
    expect(state.revision).toBeGreaterThan(firstSync);
  });

  it('playback commands do nothing without a live video', () => {
    const state = applyCommand(initialLiveState, { type: 'slide.showText', text: 'x' });
    expect(applyCommand(state, { type: 'video.playback', playing: true, positionMs: 0 })).toBe(
      state,
    );
  });

  it('Next from the song goes to the video, Next from the video skips the missing one', () => {
    const show = showItemCommand(itemA, context, 'first');
    if (!show) throw new Error('not playable');
    const state = applyCommand(initialLiveState, show);
    const nav = (s: LiveState) => ({
      presentation: s.presentation,
      slideVisible: s.layers.slide !== null,
    });
    const toVideo = crossItemCommand({ type: 'presentation.next' }, nav(state), context);
    expect(toVideo?.type === 'presentation.show' && toVideo.source.kind).toBe('video');
    const onVideo = applyCommand(state, toVideo ?? { type: 'presentation.next' });
    expect(crossItemCommand({ type: 'presentation.next' }, nav(onVideo), context)).toBeNull();
    const back = crossItemCommand({ type: 'presentation.previous' }, nav(onVideo), context);
    expect(back?.type === 'presentation.show' && back.source.id).toBe(songA.id);
  });

  it('a crash during a video does not restart it by itself', () => {
    const snapshot = toRecoverySnapshot(showClip(), () => null, now);
    const types = commandsFromSnapshot(snapshot, (p) => p).map((c) => c.type);
    expect(types).not.toContain('presentation.show');
  });
});
