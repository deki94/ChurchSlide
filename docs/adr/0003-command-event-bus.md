# ADR-0003: Commands and events as the single control path

Status: Accepted (2026-12-19)

## Context

Operator UI, keyboard, future phone remote, MIDI, Stream Deck, DMX and a camera-control app must all control or follow the show.

## Decision

All actions are serializable, zod-validated Commands dispatched to the Engine. State changes emit Events. IPC is the first adapter; WebSocket/HTTP (`/api/v1`), MIDI and OSC/DMX adapters come later using the same contract.

## Alternatives considered

- Direct function calls from UI to services: fast to write, but every integration would need new plumbing.
- Redux-style state in the renderer: state would not survive a UI crash and is not reachable from outside.

## Consequences

- Integrations are adapters, not rewrites. Command log helps debugging.

* Slightly more ceremony for each new action (schema + handler + test).
