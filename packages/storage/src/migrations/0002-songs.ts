import type { Migration } from './types';

/**
 * Songs (ROADMAP 3.2). The full song is stored as validated JSON (`SongSchema` in core);
 * columns exist only for listing, sorting and sync. `songs_fts` holds folded title,
 * authors and lyrics for diacritics-insensitive search (R-SONG-3).
 */
export const migration0002: Migration = {
  version: 2,
  name: 'songs',
  sql: `
    CREATE TABLE songs (
      id          TEXT PRIMARY KEY NOT NULL,
      title       TEXT NOT NULL,
      sort_key    TEXT NOT NULL,
      data        TEXT NOT NULL,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL,
      rev         INTEGER NOT NULL,
      deleted_at  TEXT
    ) STRICT;
    CREATE INDEX songs_sort ON songs (deleted_at, sort_key);

    CREATE VIRTUAL TABLE songs_fts USING fts5(
      song_id UNINDEXED,
      title,
      authors,
      lyrics,
      tokenize = 'unicode61 remove_diacritics 2'
    );
  `,
};
