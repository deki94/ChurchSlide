# CLAUDE.md – guide for Claude Code

Church presentation app (working name **ChurchSlide**): songs, Bible, media and announcements on multiple screens (projector, stage TV, ATEM stream) for church services. Operated by volunteers. **A failure during a service is unacceptable.**

## Read first

1. `REQUIREMENTS.md` – what we build (IDs like `R-OUT-4`).
2. `ARCHITECTURE.md` – how it is built.
3. `docs/adr/` – why. Do not contradict an Accepted ADR; propose a new ADR instead.
4. `ROADMAP.md` – the ordered steps. Work on **one step at a time**.

## Communication

- Everything in **English**: messages to the developer (Deki), plans, checklists, code, comments, commit
  messages, docs and all app UI text (Deki's request, 2026-12-20; earlier it was Slovak for messages).

## Stack

Electron (pinned) · TypeScript strict · React · electron-vite · pnpm workspaces · zod · built-in `node:sqlite` (WAL, FTS5; ADR-0004 amendment) · Vitest · Playwright (Electron) · electron-builder (NSIS).

## Project structure

```
packages/core       pure domain logic (no Electron, no fs) – schemas, commands, live state, slide generation, parsers, timers
packages/render     React slide renderer (1920×1080 logical canvas, layers, transitions, stage widgets)
packages/storage    SQLite repositories, migrations, backups, export bundles
packages/importers  song + Bible importers (run in utility process)
apps/desktop        Electron: src/main (Engine host, OutputManager, IPC), src/preload, src/shared (IPC contract),
                    src/renderer/control (operator UI), src/renderer/output (output windows)
docs/adr            Architecture Decision Records
docs/formats        our own export bundle format
docs/testing        benchmarks, sunday-checklist
```

Dependencies point inward: `apps → render/storage/importers → core`. `core` imports nothing project-internal. `render` never imports `storage`.

## Commands

```
pnpm install
pnpm dev          # run desktop app in dev mode
pnpm verify       # typecheck + lint + format check + all tests (must pass before every commit)
pnpm test         # vitest (all packages, via root vitest.config.ts projects)
pnpm test:e2e     # build + Playwright Electron tests (apps/desktop/e2e/*.e2e.ts); on Linux CI run under xvfb-run
pnpm build        # production build of the desktop app (electron-vite)
pnpm bench        # build + run in benchmark mode (3 outputs, video + cycling text, CSV log); see docs/testing/benchmarks.md
pnpm format       # prettier --write
```

Planned, not yet created: `pnpm dist` (installer, ROADMAP 10.1).

Build notes:

- Workspace packages export TypeScript sources (`exports: ./src/index.ts`); electron-vite bundles them. Add new workspace packages to `workspacePackages` in `apps/desktop/electron.vite.config.ts`.
- The preload script is built as CommonJS (`out/preload/index.cjs`) because sandboxed preloads cannot be ES modules.
- `packages/core` has no DOM or Node typings on purpose; only globals declared in `src/globals.d.ts` may be used.
- TypeScript is pinned to 6.0.x because typescript-eslint does not support 7.x yet.
- The Electron binary is downloaded by the `postinstall` script of `apps/desktop` (`install-electron`); recent Electron packages have no install script of their own. If `pnpm dev` says "Electron uninstall", run `pnpm install` again or `node apps/desktop/node_modules/electron/install.js`.
- Local media reach renderers only via the `csmedia://media/<mediaId>` protocol (`apps/desktop/src/main/media-protocol.ts`, HTTP range support). Renderers never get file paths. CSP allows `media-src 'self' csmedia:`.
- User data lives in Electron `userData` = `%APPDATA%/ChurchSlide` (from `productName`): `settings.json`, `logs/main.log` (rotating, 5 × 5 MB), `benchmarks/`, `library.db`, `backups/`, `media/` (imported files named by hash), `thumbnails/`. Env `CHURCHSLIDE_USER_DATA_DIR` overrides it (used by E2E tests only).
- Output windows are owned by `apps/desktop/src/main/output-manager.ts` (placement via pure `planOutputs` in `display-selection.ts`, watchdog via `restart-policy.ts`). In development (`!app.isPackaged`) and benchmark mode, outputs without a display open as small windows; in the packaged app they stay hidden.
- Storage: `packages/storage` wraps `node:sqlite` (`database.ts`); never import `node:sqlite` elsewhere. Migrations are TypeScript modules in `packages/storage/src/migrations/NNNN-name.ts`, registered in `migrations/index.ts`. The desktop app owns the library through `apps/desktop/src/main/library-service.ts` (`library.db`, `backups/` in userData). Crash recovery: `recovery-store.ts` (`recovery.json`).
- E2E tests that need screenshots: `CHURCHSLIDE_SCREENSHOTS=<dir> npx playwright test -c e2e screenshot` (skipped otherwise).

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
2. Briefly state the plan if the step is non-trivial.
3. Implement with tests; `pnpm verify` green.
4. Update docs touched by the change (ARCHITECTURE/ADR if a decision changed, ROADMAP checkbox, **Current status** below).
5. Tell Deki what to test manually on the projector.

## Current status

- Design approved 2026-12-19. M0 complete (0.3 benchmark passed on the Iris Xe laptop + Full HD TV; ADR-0001 confirmed).
- M1 implemented 2026-12-19, awaiting Deki's check on a real projector/TV (ROADMAP items marked `[~]`, checklist in
  `docs/testing/manual-checks.md`).
- M2 implemented 2026-12-19: `packages/storage` (node:sqlite wrapper, migrations via user_version, backups with
  retention, damaged-file recovery), LibraryService (startup/15-min/exit backups, Backups panel with restore),
  crash recovery (`recovery.json`, Resume / Start fresh banner, E2E). Library has only `app_meta` so far; real
  tables arrive with M3.
- M3 in progress: 3.1–3.5 done (song model + slides in core, `SongRepository` with FTS search, new operator
  layout with Library / slide grid / editor with autosave, `presentation.*` commands with cursor + keyboard,
  recovery restores the live song). 3.5 awaits Deki's projector test.
- M4 implemented 2026-12-19 (themes: `ThemeRepository`, Theme editor, auto-fit `TextLayer`, `SlideLayer`
  cross-fade, defaults for songs/text); 4.1/4.3 await the projector test.
- M5 in progress: 5.1 (playlist model + `PlaylistRepository`) and 5.2 (Service order panel: create, rename,
  date, sections, add songs, drag/↑↓ reorder, duplicate, per-item theme; last opened service in the control
  window's localStorage) done.
- 5.3 done (Next/Previous continue across service items, Next preview); awaits projector test.
- M6 in progress: 6.1 (media import into `userData/media`, hashing, previews probed in the control window,
  missing/unsupported flags) and 6.2 (image/video backgrounds from the Media tab) done; 6.2 awaits the projector
  test.
- 6.3 done: videos in the service order (play/pause/seek, sound only on the `main` output, repeat, auto
  next item); awaits projector + sound test.
- 6.4 done: announcement items (text and/or full-screen picture per slide, Edit/Live views); awaits projector
  test. M6 complete apart from projector checks.
- 2026-12-20/21 FreeShow-inspired UX pass (Deki's request; ideas only, FreeShow is GPL): text as service items
  via "Add text" popup (no free-text box), Library as bottom drawer, WYSIWYG slide cards with part colors,
  New song from pasted lyrics (`core/song-text.ts`), media pick/double-click, Previous/Next buttons, ↑/↓ item
  picking. Review doc: https://claude.ai/artifact/T8AkDK2QdDgWcFERwtHXYR.
- 2026-12-21 FreeShow-style restyle, phase by phase with Deki's OK after each: phase 1 frame (colour tokens in
  `control.css`, own icons in `Icon.tsx`, Show/Edit view tabs, flat buttons); phase 2 left column = service list
  in folders (`core/folder.ts`, migration 0006 `folders`, `FolderRepository`, `ServiceBrowser.tsx`, `RowMenu.tsx`)
  and the open service with a back arrow (no date picker); phase 3 centre column = `ItemView` (header strip,
  scrolling body, bottom toolbar with part jump pills and slide-size zoom, `churchslide.gridColumns`), slide cards
  with number + coloured part name + underline; phase 4 right column = output preview, ‹ › stepping, Clear all
  with icon tiles (Text/Background clear red when there is something, Black/Logo amber toggles), Next preview,
  Screens | Backups tabs (`RightTabs.tsx`); phase 5 library drawer = icon tabs, search pill, side lists (All
  songs / In this service / Changed lately; All media / Pictures / Videos), Name | First line | Changed rows,
  song details or a clock on the right; phase 6 Edit view = song, theme and text editors inside `ItemView`
  (name field in the header, cards for Song info / Parts / Order, part-coloured add pills and Delete in the
  toolbar, sticky preview). Restyle complete and approved by Deki 2026-12-24.
- M7 implemented 2026-12-24: `core/timer.ts` (end time as epoch ms, next occurrence of HH:MM (tomorrow if passed),
  rounding up so 0:00 shows exactly at the end), presentation source `timer` (onEnd hold/next),
  `render/TimerLayer.tsx` (each output redraws at second boundaries from its own clock), "Countdown" service
  item (`CountdownItem.tsx`: until a time / for minutes / clock, text above, go to next at 0:00 driven by the
  control window). Edit view = slide editor (Deki 2026-12-24, FreeShow-like): `core/slide-design.ts` (objects
  text/picture with box on the canvas, background colour/picture, `{countdown}` / `{clock}` tokens),
  `render/DesignLayer.tsx`, `DesignEditor.tsx` (add, drag, corner resize, properties); countdown items carry
  `design` (default design when missing). Text items use the same editor (slide strip + objects; `CustomSlide.design`, live
  content kind `design`; old slides open via `designFromSlide`, plain text kept via `designText`). Awaits the projector test.
- 2026-12-24 Settings page (Deki's request): third top tab "Settings" (`SettingsView.tsx`) with Screens
  (OutputsPanel), Backups and Help (Copy diagnostics); the right column now has only output, Clear and Next.
- **Next step:** M8 Bible. 3.6 importers still wait for Deki's
  ProPresenter .txt exports. Dev builds have "Add sample songs (development)".
