# ADR-0006: Bind outputs to displays by fingerprint

Status: Accepted (2026-12-19)

## Context

Windows display indexes change after reboots and re-plugging; volunteers cannot fix display assignment before every service.

## Decision

Each output stores a DisplayMatch (label, resolution, position hint). OutputManager re-binds on startup and on hot-plug events, hides outputs without a display, and never places an output on the control display without confirmation.

## Alternatives considered

- OS display index: breaks unpredictably.
- Manual assignment each start: error prone for volunteers.

## Consequences

- Outputs come back automatically. - Identical monitors need the position hint to be told apart.
