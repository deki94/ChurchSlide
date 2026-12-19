import {
  playlistSummary,
  PlaylistSchema,
  type Playlist,
  type PlaylistSummary,
} from '@churchslide/core';
import type { Database } from './database';

export class PlaylistConflictError extends Error {
  constructor(readonly playlistId: string) {
    super('This playlist was changed somewhere else. Reload it and try again.');
    this.name = 'PlaylistConflictError';
  }
}

interface PlaylistRow extends Record<string, string | number | null> {
  data: string;
}

/** Playlists in the library database (R-PL-1/2). */
export class PlaylistRepository {
  constructor(private readonly db: Database) {}

  get(id: string): Playlist | null {
    const row = this.db.get<PlaylistRow>(
      'SELECT data FROM playlists WHERE id = ? AND deleted_at IS NULL',
      id,
    );
    return row ? this.parse(row) : null;
  }

  /** Newest service date first; playlists without a date after them, newest change first. */
  list(limit = 500): PlaylistSummary[] {
    return this.db
      .all<PlaylistRow>(
        `SELECT data FROM playlists WHERE deleted_at IS NULL
         ORDER BY service_date IS NULL, service_date DESC, updated_at DESC LIMIT ?`,
        limit,
      )
      .flatMap((row) => {
        const playlist = this.parse(row);
        return playlist ? [playlistSummary(playlist)] : [];
      });
  }

  save(playlist: Playlist, expectedRev?: number): void {
    const valid = PlaylistSchema.parse(playlist);
    this.db.transaction(() => {
      const current = this.db.get<{ rev: number }>(
        'SELECT rev FROM playlists WHERE id = ?',
        valid.id,
      );
      if (current && expectedRev !== undefined && current.rev !== expectedRev) {
        throw new PlaylistConflictError(valid.id);
      }
      this.db.run(
        `INSERT INTO playlists (id, name, service_date, data, created_at, updated_at, rev, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           name = excluded.name, service_date = excluded.service_date, data = excluded.data,
           updated_at = excluded.updated_at, rev = excluded.rev, deleted_at = excluded.deleted_at`,
        valid.id,
        valid.name,
        valid.date ?? null,
        JSON.stringify(valid),
        valid.createdAt,
        valid.updatedAt,
        valid.rev,
        valid.deletedAt ?? null,
      );
    });
  }

  delete(id: string, now: Date): boolean {
    const playlist = this.get(id);
    if (!playlist) return false;
    const iso = now.toISOString();
    this.save({ ...playlist, deletedAt: iso, updatedAt: iso, rev: playlist.rev + 1 });
    return true;
  }

  private parse(row: PlaylistRow): Playlist | null {
    try {
      const parsed = PlaylistSchema.safeParse(JSON.parse(row.data));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}
