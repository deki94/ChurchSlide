# CLAUDE.md – guide for Claude Code

Church presentation app (working name **Presenter**): songs, Bible, media and announcements on multiple screens (projector, stage TV, ATEM stream) for church services. Operated by volunteers. **A failure during a service is unacceptable.**

## Read first

1. `REQUIREMENTS.md` – what we build (IDs like `R-OUT-4`).
2. `ARCHITECTURE.md` – how it is built.
3. `docs/adr/` – why. Do not contradict an Accepted ADR; propose a new ADR instead.
4. `ROADMAP.md` – the ordered steps. Work on **one step at a time**.

## Communication

- Talk to the developer (Deki) in **Slovak**.
- Code, comments, commit messages, docs and all app UI text in **English**.

## Stack

Electron (pinned) · TypeScript strict · React · electron-vite · pnpm workspaces · zod · better-sqlite3 (WAL, FTS5) · Vitest · Playwright (Electron) · electron-builder (NSIS).

## Project structure

```
packages/core       pure domain logic (no Electron, no fs) – schemas, commands, live state, slide generation, parsers, timers
packages/render     React slide renderer (1920×1080 logical canvas, layers, transitions, stage widgets)
packages/storage    SQLite repositories, migrations, backups, export bundles
packages/importers  song + Bible importers (run in utility process)
apps/desktop        Electron: src/main (Engine host, OutputManager, IPC), src/preload, src/renderer-control, src/renderer-output
docs/adr            Architecture Decision Records
docs/formats        our own export bundle format
docs/testing        benchmarks, sunday-checklist
```

Dependencies point inward: `apps → render/storage/importers → core`. `core` imports nothing project-internal. `render` never imports `storage`.

## Commands

```
pnpm install
pnpm dev          # run desktop app in dev mode
pnpm verify       # typecheck + lint + all unit/integration tests (must pass before every commit)
pnpm test         # vitest
pnpm test:e2e     # playwright electron tests
pnpm build        # production build
pnpm dist         # Windows installer
```

(Created in ROADMAP step 0.1; update this section if scripts change.)

## Conventions

- TypeScript `strict`, no `any` (use `unknown` + zod). Named exports. Files `kebab-case.ts`, React components `PascalCase.tsx`.
- Domain types are derived from zod schemas (`z.infer`), defined once in `core`.
- Every user action is a **Command** dispatched to the Engine (`core`); never call output windows or services directly from UI.
- Output windows are pure views of state received from the Engine.
- No heavy work on the main thread: parsing, imports, indexing, thumbnails go to a utility process/worker.
- Errors: never throw into an output window; show non-blocking warnings in the control window; log with context.
- IDs are UUID v7. Persisted entities carry `id`, `createdAt`, `updatedAt`, `rev`, `deletedAt?`.
- DB changes only through a new numbered migration in `packages/storage/migrations`. Never edit an existing migration.
- UI text English, short, volunteer-friendly. No technical jargon in the operator UI.
- Commits: small, Conventional Commits (`feat(core): ...`), one roadmap step may be several commits.

## Testing rules

- Anything that decides **what appears on screen** or **whether data survives** needs automated tests in the same change.
- Pure logic → unit tests in `core`. Storage → integration tests on a temp SQLite file. Rendering → Playwright screenshots. Crash/recovery → E2E.
- Run only failing tests while fixing; run `pnpm verify` before declaring a step done.
- Some steps need a **manual projector test**; say exactly what Deki should check.

## Do NOT change without asking Deki

- Anything in an Accepted ADR (stack, process model, command bus, storage, rendering canvas, display binding).
- The persisted data model or export bundle format (beyond adding a migration for an agreed change).
- The public command/event contract once an external adapter exists.
- Electron major version, adding a native dependency, or any network/telemetry behaviour.
- Auto-update behaviour (must stay manual, never while live).
- Never copy names, UI design or file formats of commercial presentation software.

## Workflow for each roadmap step

1. Read the step in `ROADMAP.md` and related requirements.
2. Briefly state the plan (in Slovak) if the step is non-trivial.
3. Implement with tests; `pnpm verify` green.
4. Update docs touched by the change (ARCHITECTURE/ADR if a decision changed, ROADMAP checkbox, **Current status** below).
5. Tell Deki what to test manually on the projector.

## Current status

- Design phase completed and approved on 2026-12-19 (REQUIREMENTS, ARCHITECTURE, ADR-0001..0010, ROADMAP).
- No code yet.
- **Next step:** ROADMAP 0.1 Monorepo skeleton, then 0.2 First output.
