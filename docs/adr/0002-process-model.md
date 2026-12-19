# ADR-0002: Authoritative engine in main process, outputs as isolated renderers

Status: Accepted (2026-12-19)

## Context

A crash or hang in one output must not affect the control window or other outputs.

## Decision

The Electron main process hosts the Engine, the single source of truth for live state and data. Control window and every output are separate renderer processes that only render state they receive. OutputManager watches outputs and recreates crashed/hung windows, re-sending current state. Heavy work (imports, indexing, thumbnails) runs in utility processes.

## Alternatives considered

- Control window as owner of state (simpler at first): a UI crash would lose live state; remote control would depend on the UI.
- One window with multiple views: one crash kills all outputs.
- Render once offscreen and stream frames to outputs: high CPU/GPU copy cost on weak hardware.

## Consequences

- Fault isolation, natural fit for remote control.

* All UI-to-output interaction goes through IPC; state messages must be small and versioned.
