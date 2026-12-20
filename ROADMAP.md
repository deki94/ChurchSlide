# Roadmap

> Each step is small, ends with green tests and something you can **see on a real projector**.
> `[~]` = implemented, waiting for manual verification. Mark a step `[x]` only when its "Done when" is verified. Keep `CLAUDE.md > Current status` in sync.
> IDs (R-...) refer to `REQUIREMENTS.md`.

## M0 – Skeleton and risk check

- [x] **0.1 Monorepo skeleton** _(verified on Windows 2026-12-19)_: pnpm workspaces, `packages/core|render|storage|importers`, `apps/desktop` (electron-vite, React, TS strict), ESLint + Prettier, Vitest, one passing test per package, CI script `pnpm verify` (typecheck + lint + test).
      _Done when:_ `pnpm install && pnpm verify && pnpm dev` work on Windows.
- [x] **0.2 First output** _(verified on Windows with a Full HD TV 2026-12-19)_: control window with a text box + "Show" / "Clear"; one fullscreen output window on the second display renders the text via `render` on the 1920×1080 canvas. Commands go Control → Engine → Output.
      _Done when:_ typed text appears on the projector; Clear empties it.
- [x] **0.3 Video benchmark (go/no-go for ADR-0001)** _(passed 2026-12-19 on the Iris Xe laptop + Full HD TV, see docs/testing/benchmarks.md)_: looping 1080p H.264 background + changing text on 3 output windows. Simple FPS/dropped-frame overlay (dev only).
      _Done when:_ smooth on the Iris Xe laptop for 30 min; numbers recorded in `docs/testing/benchmarks.md`.

## M1 – Engine foundations

- [~] 1.1 Command/event bus in `core` with zod schemas, typed IPC bridge in preload, command log. _(2026-12-19: engine events, default shortcuts F1–F5/B/L, command log in main.log)_
- [~] 1.2 LiveState reducer + layers (background/slide/overlay), clear actions, Black, Logo (R-OP-3). _(2026-12-19, awaiting projector check)_
- [~] 1.3 OutputManager: display fingerprint binding, hot-plug, control-display safety rule, picture adjustment + Identify (R-OUT-5, R-OUT-6, R-OUT-7). _(2026-12-19, awaiting projector/TV check incl. unplug/replug)_
- [~] 1.4 Output watchdog: crash/hang → respawn with state (R-REL-4). E2E test kills renderer. _(2026-12-19, E2E green)_
- [~] 1.5 Logging + "Copy diagnostics" (R-REL-7). _(2026-12-19)_

## M2 – Storage

- [x] 2.1 SQLite setup, migration runner, base entity fields (id/rev/updatedAt/deletedAt). _(node:sqlite, ADR-0004 amendment; entity fields come with the first entity tables in M3)_
- [x] 2.2 Automatic backups + restore (R-REL-3), backup before migration.
- [x] 2.3 Recovery snapshot + "Resume where you left off" (R-REL-5). _(text, background, Black/Logo; playlist position with M5)_
- [x] 2.4 Settings file with schema version. _(pulled forward into 1.3: `settings.json`, atomic save, broken file moved aside)_

## M3 – Songs

- [x] 3.1 Song model, slide generation, arrangement expansion (unit tests).
- [x] 3.2 Library repository + FTS search, diacritics-insensitive (R-SONG-3).
- [x] 3.3 Library UI: list, search, open. _(new operator layout per docs/ui/operator-window.md)_
- [x] 3.4 Song editor: sections, slide breaks, arrangements, preview, overflow warning (R-SONG-1/2/4). _(autosave; overflow is a line-count/length heuristic until themes auto-fit in M4)_
- [~] 3.5 Go live with a song: slide grid, next/prev, keyboard (R-OP-1/2). _Projector test._
- [ ] 3.6 Importers in a utility process: plain text (ProPresenter text export), OpenLyrics, ChordPro, bulk import report (R-SONG-5). Test with real exported songs.

## M4 – Themes

- [~] 4.1 Theme model + renderer: font, auto-fit, outline/shadow, text box, background color/image (R-THEME-1). _(image background comes with the media library, M6; projector test pending)_
- [x] 4.2 Theme editor with live preview.
- [~] 4.3 Fade/cut transitions. _(projector test pending)_
- [x] 4.4 Default themes per item type (R-THEME-2). _(songs and text now; scripture/announcements with their items, per output role with M7)_

## M5 – Playlist

- [x] 5.1 Playlist model, CRUD, item kinds (R-PL-1).
- [x] 5.2 Playlist UI: drag & drop, duplicate, per-item theme (R-PL-2).
- [~] 5.3 Live navigation across items, current + next preview, live snapshot rule (R-PL-3, R-OP-5). _(songs; other item kinds join with M6–M8; projector test pending)_

## M6 – Media

- [x] 6.1 Media import into managed folder, metadata, thumbnails (worker), missing/unsupported flags (R-MEDIA-2). _(copy + hash streamed in main; size/duration/thumbnail probed by Chromium in the control window, so no decoding in main)_
- [~] 6.2 Image + video backgrounds with seamless loop (R-MEDIA-1). _(projector test pending)_
- [~] 6.3 Foreground video item: play/pause/seek, audio only on main output. _(sound, repeat, go-to-next-item options per item; projector + sound test pending)_
- [~] 6.4 Announcement (slides) items (R-MEDIA-4). _(text and/or a full-screen picture per slide; projector test pending)_

## M7 – Timers

- [ ] 7.1 Countdown to clock time / duration / clock, local rendering on outputs (R-TIME-1/3).
- [ ] 7.2 Countdown item in playlist with end behaviour (R-TIME-2). _Projector test: countdown ending exactly at a set time._

## M8 – Bible

- [ ] 8.1 Bible schema + importers (Zefania, OSIS, Beblia, OpenSong) in worker (R-BIBLE-1).
- [ ] 8.2 Reference parser EN + SK, heavy unit tests (R-BIBLE-2).
- [ ] 8.3 Lookup UI + full-text search (R-BIBLE-3).
- [ ] 8.4 Scripture slides: splitting, reference line, second translation (R-BIBLE-4/5/6).

## M9 – Multi-output looks

- [ ] 9.1 Output configuration UI: roles, displays, layers per output (R-OUT-1/2).
- [ ] 9.2 Stage display layout: current/next/clock/countdown/message (R-OUT-3, R-OP-4).
- [ ] 9.3 Stream output: key-color background, lower-third look, full-slide look (R-OUT-4). _ATEM test._

## M10 – Release 1.0

- [ ] 10.1 Windows installer (electron-builder NSIS), app icon, version info.
- [ ] 10.2 Manual update check, install only on click while not live (R-REL-8).
- [ ] 10.3 Soak test 2 h on baseline laptop (R-REL-9); fix findings.
- [ ] 10.4 "Sunday checklist" (`docs/testing/sunday-checklist.md`) on production setup with ATEM.
- [ ] 10.5 Dress rehearsal: full service flow (REQUIREMENTS §4) without the old software → **deploy**.

## After 1.0

1.1 Web planner + sync · Phone remote / browser stage · NDI · `.pro` importer · API.Bible · CCLI reporting · MIDI · OSC/DMX · camera-control app integration · macOS.
