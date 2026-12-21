import type { Migration } from './types';

/** Folders for the service list (FreeShow-style organisation, 2026-12-21). */
export const migration0006: Migration = {
  version: 6,
  name: 'folders',
  sql: `
    CREATE TABLE folders (
      id          TEXT PRIMARY KEY NOT NULL,
      name        TEXT NOT NULL,
      parent_id   TEXT,
      data        TEXT NOT NULL,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL,
      rev         INTEGER NOT NULL,
      deleted_at  TEXT
    ) STRICT;
  `,
};
