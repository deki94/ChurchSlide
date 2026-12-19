import type { Migration } from './types';

/**
 * Initial schema: app metadata only. Domain tables (songs, playlists, media, ...)
 * arrive in their own migrations with the roadmap steps that need them.
 */
export const migration0001: Migration = {
  version: 1,
  name: 'initial',
  sql: `
    CREATE TABLE app_meta (
      key   TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    ) STRICT;
  `,
};
