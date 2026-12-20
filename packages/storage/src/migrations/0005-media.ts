import type { Migration } from './types';

/** Media library (ROADMAP M6). Files live in `media/` named by hash; rows hold the metadata. */
export const migration0005: Migration = {
  version: 5,
  name: 'media',
  sql: `
    CREATE TABLE media (
      id          TEXT PRIMARY KEY NOT NULL,
      kind        TEXT NOT NULL,
      sha256      TEXT NOT NULL,
      sort_key    TEXT NOT NULL,
      data        TEXT NOT NULL,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL,
      rev         INTEGER NOT NULL,
      deleted_at  TEXT
    ) STRICT;
    CREATE INDEX media_list ON media (deleted_at, kind, sort_key);
    CREATE INDEX media_sha ON media (sha256);
  `,
};
