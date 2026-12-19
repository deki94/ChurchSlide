# ADR-0004: SQLite library with JSON export bundles

Status: Accepted (2026-12-19)

## Context

Thousands of songs, Bible translations (~31k verses each), playlists, media metadata; must survive power loss; must search fast; must be backed up and moved between PCs.

## Decision

One SQLite database (better-sqlite3, WAL) with FTS5 search, forward-only migrations with automatic pre-migration backup, periodic online backups with retention. Media copied into a managed folder by hash. Interchange and manual backup via an open zip bundle (manifest.json + JSON entities + media). Every entity has UUID v7, rev, updatedAt, deletedAt for future sync.

## Alternatives considered

- One JSON file per song/playlist: human readable and git friendly, but no transactions, slow full-text search, partial writes on crash.
- Embedded document DB (e.g. LevelDB, NeDB): less tooling, weaker querying, less maintained.

## Consequences

- Atomic writes, fast search, easy backup via SQLite backup API.

* Native module must match the Electron ABI (handled by electron-builder rebuild).
