# ADR-0008: Offline Bible data imported from open XML formats

Status: Accepted (2026-12-19)

## Context

Need several translations incl. Slovak, fully offline. Copyright varies per translation.

## Decision

Import Zefania, OSIS, Beblia and OpenSong XML into SQLite (verses table + FTS5). No copyrighted translation is bundled with the app; each translation records its license/source. Online API.Bible may be added later as an optional source (FreeShow uses the same split).

## Alternatives considered

- Online-only API: violates offline requirement.
- Bundling translations: license risk.

## Consequences

- Fast offline lookup. - The church must obtain permitted files for each translation.
