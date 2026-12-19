# ADR-0004: SQLite library with JSON export bundles

Status: Accepted (2026-12-19)

## Context

Thousands of songs, Bible translations (~31k verses each), playlists, media metadata; must survive power loss; must search fast; must be backed up and moved between PCs.

## Decision

One SQLite database (built-in `node:sqlite` of Electron's Node runtime, WAL, `synchronous = FULL`) with FTS5 search, forward-only migrations with automatic pre-migration backup, periodic online backups with retention. Media copied into a managed folder by hash. Interchange and manual backup via an open zip bundle (manifest.json + JSON entities + media). Every entity has UUID v7, rev, updatedAt, deletedAt for future sync.

## Alternatives considered

- One JSON file per song/playlist: human readable and git friendly, but no transactions, slow full-text search, partial writes on crash.
- Embedded document DB (e.g. LevelDB, NeDB): less tooling, weaker querying, less maintained.

## Consequences

- Atomic writes, fast search, easy backup via SQLite backup API.
- No native module: nothing to rebuild for the Electron ABI, fewer install/packaging failures.

## Amendment (2026-12-19): `node:sqlite` instead of better-sqlite3

Decided by Deki during ROADMAP M2. Electron 45 ships Node 24 with `node:sqlite` (SQLite 3.54.1).
Verified inside Electron: WAL, online `backup()`, and FTS5 with `unicode61 remove_diacritics 2`
(search "svaty" finds "Svätý") all work. better-sqlite3 was dropped because it is a native module
that must be rebuilt for every Electron upgrade, which is the most common source of broken installs.

- The API is synchronous like better-sqlite3; `packages/storage/src/database.ts` wraps it so the
  rest of the code does not depend on it directly (swapping back stays a local change).
- `node:sqlite` is still marked experimental in Node 24; the wrapper and the integration tests pin the
  behaviour we rely on. Re-run `pnpm test` after every Electron upgrade.
- Storage code runs in the main process for now (small, fast queries). Large imports and indexing
  still go to a utility process (ADR-0002).
