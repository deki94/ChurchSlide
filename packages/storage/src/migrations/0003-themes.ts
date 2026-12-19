import type { Migration } from './types';

/** Themes (ROADMAP M4). Stored like songs: validated JSON plus columns for listing and sync. */
export const migration0003: Migration = {
  version: 3,
  name: 'themes',
  sql: `
    CREATE TABLE themes (
      id          TEXT PRIMARY KEY NOT NULL,
      name        TEXT NOT NULL,
      sort_key    TEXT NOT NULL,
      data        TEXT NOT NULL,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL,
      rev         INTEGER NOT NULL,
      deleted_at  TEXT
    ) STRICT;
    CREATE INDEX themes_sort ON themes (deleted_at, sort_key);
  `,
};
