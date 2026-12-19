import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addItem, createPlaylist, touchEntity } from '@churchslide/core';
import { openDatabase, type Database } from './database';
import { runMigrations } from './migrate';
import { MIGRATIONS } from './migrations';
import { PlaylistConflictError, PlaylistRepository } from './playlist-repository';

let dir: string;
let db: Database;
let playlists: PlaylistRepository;
const now = new Date('2026-12-19T10:00:00Z');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cs-playlists-'));
  db = openDatabase(join(dir, 'library.db'));
  runMigrations(db, MIGRATIONS);
  playlists = new PlaylistRepository(db);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('PlaylistRepository', () => {
  it('saves and loads a playlist with items unchanged', () => {
    const playlist = addItem(createPlaylist('Sunday', now, '2026-12-20'), {
      kind: 'song',
      songId: 'song-1',
    });
    playlists.save(playlist);
    expect(playlists.get(playlist.id)).toEqual(playlist);
  });

  it('lists newest service first, undated last', () => {
    playlists.save(createPlaylist('Undated', now));
    playlists.save(createPlaylist('Old', now, '2026-12-13'));
    playlists.save(createPlaylist('Next', now, '2026-12-20'));
    expect(playlists.list().map((p) => [p.name, p.itemCount])).toEqual([
      ['Next', 0],
      ['Old', 0],
      ['Undated', 0],
    ]);
  });

  it('refuses a stale save and hides deleted playlists', () => {
    const playlist = createPlaylist('Sunday', now);
    playlists.save(playlist);
    playlists.save(touchEntity({ ...playlist, name: 'A' }, now), 1);
    expect(() => playlists.save(touchEntity({ ...playlist, name: 'B' }, now), 1)).toThrow(
      PlaylistConflictError,
    );
    expect(playlists.delete(playlist.id, now)).toBe(true);
    expect(playlists.get(playlist.id)).toBeNull();
    expect(playlists.list()).toEqual([]);
  });
});
