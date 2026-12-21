import { migration0001 } from './0001-initial';
import { migration0002 } from './0002-songs';
import { migration0003 } from './0003-themes';
import { migration0004 } from './0004-playlists';
import { migration0005 } from './0005-media';
import { migration0006 } from './0006-folders';
import type { Migration } from './types';

export type { Migration } from './types';

/** All migrations in order. Add new ones at the end (CLAUDE.md: never edit an existing one). */
export const MIGRATIONS: readonly Migration[] = [
  migration0001,
  migration0002,
  migration0003,
  migration0004,
  migration0005,
  migration0006,
];
