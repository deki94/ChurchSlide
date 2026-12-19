import { migration0001 } from './0001-initial';
import type { Migration } from './types';

export type { Migration } from './types';

/** All migrations in order. Add new ones at the end (CLAUDE.md: never edit an existing one). */
export const MIGRATIONS: readonly Migration[] = [migration0001];
