import { foldText, searchWords, SongSchema, type Song } from '@churchslide/core';
import type { Database } from './database';

/** What the library list needs, without loading whole songs. */
export interface SongSummary {
  id: string;
  title: string;
  authors: string[];
  /** First line of the first slide, to tell songs with similar titles apart. */
  firstLine: string;
  updatedAt: string;
}

export class SongConflictError extends Error {
  constructor(readonly songId: string) {
    super('This song was changed somewhere else. Reload it and try again.');
    this.name = 'SongConflictError';
  }
}

interface SongRow extends Record<string, string | number | null> {
  id: string;
  title: string;
  data: string;
  updated_at: string;
}

function firstLineOf(song: Song): string {
  for (const section of song.sections) {
    for (const slide of section.slides) {
      const line = slide.split('\n').find((candidate) => candidate.trim().length > 0);
      if (line) return line.trim();
    }
  }
  return '';
}

function toSummary(song: Song): SongSummary {
  return {
    id: song.id,
    title: song.title,
    authors: song.authors,
    firstLine: firstLineOf(song),
    updatedAt: song.updatedAt,
  };
}

/** FTS5 query: every word must match as a word start ("amaz gra" finds "Amazing Grace"). */
function ftsQuery(words: string[]): string {
  return words.map((word) => `"${word}"*`).join(' ');
}

/** Songs in the library database (R-SONG-1..3). */
export class SongRepository {
  constructor(private readonly db: Database) {}

  /** Returns null for an unknown, deleted or unreadable song. */
  get(id: string): Song | null {
    const row = this.db.get<SongRow>(
      'SELECT id, title, data, updated_at FROM songs WHERE id = ? AND deleted_at IS NULL',
      id,
    );
    return row ? this.parse(row) : null;
  }

  /**
   * Saves a new song or a changed one. `expectedRev` is the rev the editor started from;
   * if the stored song has moved on, nothing is saved (SongConflictError).
   */
  save(song: Song, expectedRev?: number): void {
    const valid = SongSchema.parse(song);
    this.db.transaction(() => {
      const current = this.db.get<{ rev: number }>('SELECT rev FROM songs WHERE id = ?', valid.id);
      if (current && expectedRev !== undefined && current.rev !== expectedRev) {
        throw new SongConflictError(valid.id);
      }
      this.db.run(
        `INSERT INTO songs (id, title, sort_key, data, created_at, updated_at, rev, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           title = excluded.title, sort_key = excluded.sort_key, data = excluded.data,
           updated_at = excluded.updated_at, rev = excluded.rev, deleted_at = excluded.deleted_at`,
        valid.id,
        valid.title,
        foldText(valid.title),
        JSON.stringify(valid),
        valid.createdAt,
        valid.updatedAt,
        valid.rev,
        valid.deletedAt ?? null,
      );
      this.db.run('DELETE FROM songs_fts WHERE song_id = ?', valid.id);
      if (!valid.deletedAt) {
        this.db.run(
          'INSERT INTO songs_fts (song_id, title, authors, lyrics) VALUES (?, ?, ?, ?)',
          valid.id,
          valid.title,
          valid.authors.join(' '),
          valid.sections.flatMap((section) => section.slides).join('\n'),
        );
      }
    });
  }

  /** Moves a song to the trash (tombstone, ARCHITECTURE §7). */
  delete(id: string, now: Date): boolean {
    const song = this.get(id);
    if (!song) return false;
    const iso = now.toISOString();
    this.save({ ...song, deletedAt: iso, updatedAt: iso, rev: song.rev + 1 });
    return true;
  }

  count(): number {
    return Number(
      this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM songs WHERE deleted_at IS NULL')?.n ??
        0,
    );
  }

  /** All songs, sorted by title ignoring case and diacritics. */
  list(limit = 5000): SongSummary[] {
    return this.db
      .all<SongRow>(
        `SELECT id, title, data, updated_at FROM songs
         WHERE deleted_at IS NULL ORDER BY sort_key, id LIMIT ?`,
        limit,
      )
      .flatMap((row) => {
        const song = this.parse(row);
        return song ? [toSummary(song)] : [];
      });
  }

  /**
   * Search by title, author and lyrics, diacritics-insensitive ("chvala" finds "Chvála").
   * Title matches come first. An empty query lists all songs.
   */
  search(query: string, limit = 200): SongSummary[] {
    const words = searchWords(query);
    if (words.length === 0) return this.list(limit);
    const rows = this.db.all<SongRow>(
      `SELECT s.id, s.title, s.data, s.updated_at
       FROM songs_fts f JOIN songs s ON s.id = f.song_id
       WHERE songs_fts MATCH ? AND s.deleted_at IS NULL
       ORDER BY bm25(songs_fts, 0, 10.0, 3.0, 1.0), s.sort_key
       LIMIT ?`,
      ftsQuery(words),
      limit,
    );
    return rows.flatMap((row) => {
      const song = this.parse(row);
      return song ? [toSummary(song)] : [];
    });
  }

  private parse(row: SongRow): Song | null {
    try {
      const parsed = SongSchema.safeParse(JSON.parse(row.data));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}
