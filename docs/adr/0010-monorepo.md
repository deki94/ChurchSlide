# ADR-0010: pnpm monorepo with core / render / storage / importers / apps

Status: Accepted (2026-12-19)

## Context

Desktop now; web planner and remote later must share domain logic and rendering.

## Decision

pnpm workspaces: `packages/core` (pure domain), `packages/render`, `packages/storage`, `packages/importers`, `apps/desktop`, later `apps/planner`, `apps/remote`. Dependencies point inward to `core`.

## Alternatives considered

- Single package: faster start, but sharing with planner/remote later means a painful split.
- Nx/Turborepo: more tooling than a solo developer needs now; can be added later.

## Consequences

- Clear boundaries that Claude Code can respect; most logic testable without Electron.

* Slightly more setup in the skeleton step.
