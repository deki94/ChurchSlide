import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSong, touchEntity, type Song } from '@churchslide/core';
import { openDatabase, type Database } from './database';
import { runMigrations } from './migrate';
import { MIGRATIONS } from './migrations';
import { SongConflictError, SongRepository } from './song-repository';

let dir: string;
let db: Database;
let songs: SongRepository;
const now = new Date('2026-12-19T10:00:00Z');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cs-songs-'));
  db = openDatabase(join(dir, 'library.db'));
  runMigrations(db, MIGRATIONS);
  songs = new SongRepository(db);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function song(title: string, lyrics: string[], authors: string[] = []): Song {
  return createSong(
    {
      title,
      authors,
      sections: lyrics.map((text, i) => ({
        kind: 'verse',
        label: `Verse ${i + 1}`,
        slides: [text],
      })),
    },
    now,
  );
}

describe('SongRepository', () => {
  it('saves and loads a song unchanged', () => {
    const original = song('Svätý Pán', ['Svätý, svätý, svätý\nPán Boh všemohúci'], ['Ján Novák']);
    songs.save(original);
    expect(songs.get(original.id)).toEqual(original);
    expect(songs.count()).toBe(1);
  });

  it('survives closing and reopening the database', () => {
    const original = song('Amazing Grace', ['Amazing grace']);
    songs.save(original);
    db.close();
    db = openDatabase(join(dir, 'library.db'));
    expect(new SongRepository(db).get(original.id)?.title).toBe('Amazing Grace');
  });

  it('lists songs sorted by title ignoring case and diacritics', () => {
    for (const title of ['Čistý', 'amen', 'Ábel', 'Chvála', 'Zem']) songs.save(song(title, ['x']));
    expect(songs.list().map((s) => s.title)).toEqual(['Ábel', 'amen', 'Chvála', 'Čistý', 'Zem']);
  });

  it('finds songs without diacritics, by title, author and lyrics, as you type', () => {
    songs.save(song('Chvála Ti, Pane', ['Velebím Ťa'], ['Mária Kováčová']));
    songs.save(song('Amazing Grace', ['How sweet the sound']));
    const titles = (query: string) => songs.search(query).map((s) => s.title);
    expect(titles('chvala')).toEqual(['Chvála Ti, Pane']);
    expect(titles('CHVÁLA')).toEqual(['Chvála Ti, Pane']);
    expect(titles('velebim ta')).toEqual(['Chvála Ti, Pane']);
    expect(titles('kovacova')).toEqual(['Chvála Ti, Pane']);
    expect(titles('swe')).toEqual(['Amazing Grace']);
    expect(titles('amaz gra')).toEqual(['Amazing Grace']);
    expect(titles('nothing here')).toEqual([]);
    expect(titles('  ')).toHaveLength(2);
  });

  it('ranks title matches above lyric matches', () => {
    songs.save(song('Other song', ['we sing grace grace grace']));
    songs.save(song('Grace', ['something else']));
    expect(songs.search('grace').map((s) => s.title)).toEqual(['Grace', 'Other song']);
  });

  it('search treats quotes and FTS syntax as plain text', () => {
    songs.save(song('Ó, "Pane" AND NOT', ['x']));
    expect(songs.search('"pane" AND NOT (')).toHaveLength(1);
    expect(songs.search('NEAR(')).toEqual([]);
  });

  it('updates the search index when a song changes', () => {
    const original = song('Old title', ['some words']);
    songs.save(original);
    songs.save(touchEntity({ ...original, title: 'New title' }, now), original.rev);
    expect(songs.search('old')).toEqual([]);
    expect(songs.search('new').map((s) => s.title)).toEqual(['New title']);
    expect(songs.list()).toHaveLength(1);
  });

  it('refuses to overwrite a newer version (conflict)', () => {
    const original = song('Song', ['a']);
    songs.save(original);
    songs.save(touchEntity({ ...original, title: 'Changed elsewhere' }, now), 1);
    expect(() => songs.save(touchEntity({ ...original, title: 'Stale edit' }, now), 1)).toThrow(
      SongConflictError,
    );
    expect(songs.get(original.id)?.title).toBe('Changed elsewhere');
  });

  it('deleting hides the song from get, list and search but keeps a tombstone', () => {
    const original = song('Goodbye', ['bye']);
    songs.save(original);
    expect(songs.delete(original.id, now)).toBe(true);
    expect(songs.get(original.id)).toBeNull();
    expect(songs.list()).toEqual([]);
    expect(songs.search('goodbye')).toEqual([]);
    expect(db.get('SELECT rev, deleted_at FROM songs')).toEqual({
      rev: 2,
      deleted_at: now.toISOString(),
    });
    expect(songs.delete(original.id, now)).toBe(false);
  });

  it('skips a damaged row instead of failing the whole list', () => {
    songs.save(song('Good', ['x']));
    const bad = song('Bad', ['y']);
    songs.save(bad);
    db.run("UPDATE songs SET data = '{broken' WHERE id = ?", bad.id);
    expect(songs.list().map((s) => s.title)).toEqual(['Good']);
    expect(songs.get(bad.id)).toBeNull();
  });

  it('rejects an invalid song', () => {
    expect(() => songs.save({ ...song('x', ['x']), title: '' })).toThrow();
    expect(songs.count()).toBe(0);
  });

  it('summary carries the first line of lyrics', () => {
    songs.save(song('Title', ['\nFirst line\nsecond']));
    expect(songs.list()[0]?.firstLine).toBe('First line');
  });
});
