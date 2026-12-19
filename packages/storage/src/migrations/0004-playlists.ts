import type { Migration } from './types';

/** Playlists / service orders (ROADMAP M5). Validated JSON plus columns for listing and sync. */
export const migration0004: Migration = {
  version: 4,
  name: 'playlists',
  sql: `
    CREATE TABLE playlists (
      id          TEXT PRIMARY KEY NOT NULL,
      name        TEXT NOT NULL,
      service_date TEXT,
      data        TEXT NOT NULL,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL,
      rev         INTEGER NOT NULL,
      deleted_at  TEXT
    ) STRICT;
    CREATE INDEX playlists_order ON playlists (deleted_at, service_date, updated_at);
  `,
};
