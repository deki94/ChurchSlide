import { describe, expect, it } from 'vitest';
import {
  addItem,
  createPlaylist,
  duplicateItem,
  moveItem,
  PlaylistSchema,
  removeItem,
  updateItem,
  type Playlist,
} from './playlist';

const now = new Date('2026-12-20T08:00:00Z');

function sample(): Playlist {
  let playlist = createPlaylist('Sunday', now, '2026-12-20');
  playlist = addItem(playlist, { kind: 'header', title: 'Worship' });
  playlist = addItem(playlist, { kind: 'song', songId: 'a' });
  playlist = addItem(playlist, { kind: 'song', songId: 'b' });
  playlist = addItem(playlist, { kind: 'song', songId: 'c' });
  return playlist;
}
const kinds = (p: Playlist) => p.items.map((i) => (i.kind === 'song' ? i.songId : i.kind));

describe('playlist', () => {
  it('creates a valid playlist and adds items with unique ids', () => {
    const playlist = sample();
    expect(PlaylistSchema.safeParse(playlist).success).toBe(true);
    expect(kinds(playlist)).toEqual(['header', 'a', 'b', 'c']);
    expect(new Set(playlist.items.map((i) => i.id)).size).toBe(4);
  });

  it('inserts at a position', () => {
    expect(kinds(addItem(sample(), { kind: 'song', songId: 'x' }, 1))).toEqual([
      'header',
      'x',
      'a',
      'b',
      'c',
    ]);
  });

  it('moves items (drag and drop)', () => {
    const playlist = sample();
    const c = playlist.items[3]?.id ?? '';
    expect(kinds(moveItem(playlist, c, 1))).toEqual(['header', 'c', 'a', 'b']);
    expect(kinds(moveItem(playlist, playlist.items[0]?.id ?? '', 99))).toEqual([
      'a',
      'b',
      'c',
      'header',
    ]);
    expect(moveItem(playlist, 'missing', 0)).toBe(playlist);
  });

  it('duplicates right after the original with a new id', () => {
    const playlist = sample();
    const a = playlist.items[1];
    const result = duplicateItem(playlist, a?.id ?? '');
    expect(kinds(result)).toEqual(['header', 'a', 'a', 'b', 'c']);
    expect(result.items[2]?.id).not.toBe(a?.id);
    expect(PlaylistSchema.safeParse(result).success).toBe(true);
  });

  it('removes and updates items (per-item theme)', () => {
    const playlist = sample();
    const b = playlist.items[2]?.id ?? '';
    expect(kinds(removeItem(playlist, b))).toEqual(['header', 'a', 'c']);
    const themed = updateItem(playlist, b, (item) => ({ ...item, themeId: 'big' }));
    expect(themed.items[2]?.themeId).toBe('big');
    expect(themed.items[2]?.id).toBe(b);
  });

  it('rejects duplicate item ids and a bad date', () => {
    const playlist = sample();
    const first = playlist.items[1];
    if (!first) throw new Error();
    expect(PlaylistSchema.safeParse({ ...playlist, items: [first, first] }).success).toBe(false);
    expect(PlaylistSchema.safeParse({ ...playlist, date: '20.12.2026' }).success).toBe(false);
  });
});
