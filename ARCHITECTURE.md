# Architecture

> Status: **Approved 2026-12-19** (design phase). Working product name: _ChurchSlide_ (may stay final).
> Decisions referenced as ADR-NNNN live in `docs/adr/`.

## 1. Goals that drive the architecture

1. **Never fail during a service.** A fault in one part (a video file, one output window, an importer) must not take down the rest. The operator can always clear the screen.
2. **Simple for volunteers.** One control window, predictable behaviour, no hidden modes.
3. **Smooth media on weak hardware.** Baseline test machine: Intel Iris Xe laptop (i7-1280P, 32 GB RAM). Production: Windows 11 PC with a dedicated GPU.
4. **Offline first.** Everything needed for a service is local. Network is optional.
5. **Extensible without rewrites.** Remote control, web planner, MIDI, DMX, NDI and a future camera-control app plug into the same command/event interface.
6. **Built in small, testable steps by one developer with Claude Code.**

## 2. Technology (ADR-0001)

| Concern              | Choice                                                            |
| -------------------- | ----------------------------------------------------------------- |
| Runtime / shell      | Electron (version pinned, upgraded deliberately)                  |
| Language             | TypeScript, `strict`                                              |
| UI                   | React                                                             |
| Build                | electron-vite, pnpm workspaces                                    |
| Validation / schemas | zod (single source for types + runtime validation)                |
| Storage              | SQLite via built-in `node:sqlite` (WAL), FTS5 for search          |
| Tests                | Vitest (unit/integration), Playwright for Electron (E2E + visual) |
| Packaging            | electron-builder, NSIS installer for Windows; macOS later         |

## 3. Process model (ADR-0002)

```
┌────────────────────────────── Main process (Node) ──────────────────────────────┐
│  Engine (authoritative state)                                                   │
│   ├─ CommandBus ──► handlers ──► LiveState / Library changes ──► EventBus       │
│   ├─ Services: Library, Bible, Media, Playlist, Timer, Theme, Settings          │
│   ├─ OutputManager (displays, windows, watchdog/respawn)                        │
│   ├─ Persistence (SQLite repositories, migrations, backups, crash recovery)     │
│   └─ Adapters: IPC (1.0) │ WebSocket/HTTP API (later) │ MIDI │ OSC/DMX (later)  │
└────────────▲──────────────────────────────▲──────────────────────────▲──────────┘
             │ commands / state + events    │ render state             │
   ┌─────────┴─────────┐        ┌───────────┴──────────┐   ┌───────────┴──────────┐
   │ Control window    │        │ Output: Main         │   │ Output: Stage / Stream│
   │ (React UI,        │        │ (own renderer process,│   │ (own renderer process)│
   │  renderer process)│        │  fullscreen, display 2)│   │                      │
   └───────────────────┘        └──────────────────────┘   └──────────────────────┘
```

Rules:

- **The main process owns the truth.** All live state (what is on which output) and all data writes happen in the Engine. Windows are views.
- **Every window is a separate renderer process.** Output windows render only what the Engine tells them. If an output renderer crashes or hangs (`render-process-gone`, unresponsive), the OutputManager recreates it and re-sends the current state. Target: back on screen in < 2 s, control window unaffected.
- **Main process is kept small and boring.** No media decoding, no heavy parsing on the main thread. Long work (imports, Bible indexing, thumbnail generation) runs in a `utilityProcess`/worker so a bad file cannot crash or freeze the Engine.
- **Control UI never talks to outputs directly.** Control → Engine → Outputs. This is what makes remote control and integrations "free" later.

## 4. Modules (monorepo layout, ADR-0010)

```
packages/
  core/        Pure TypeScript domain: schemas, commands, events, live-state reducer,
               slide generation, arrangement expansion, scripture reference parser,
               timers. No Electron, no Node I/O. Most tests live here.
  render/      React slide renderer: layers, text layout + auto-fit, transitions,
               stage-display widgets. Pure function of (RenderState, Theme). Used by
               output windows, control-window previews, later planner + browser stage.
  storage/     SQLite repositories, migrations, backup/restore, export bundles.
  importers/   Song importers (plain text, OpenLyrics, ChordPro; .pro later) and
               Bible importers (Zefania, OSIS, Beblia, OpenSong XML). Run in worker.
apps/
  desktop/     Electron app: main (Engine host, OutputManager, IPC), preload (typed,
               minimal bridge), renderer-control (operator UI), renderer-output.
  planner/     (1.1) Web planner.
  remote/      (later) Phone/tablet remote + browser stage display.
```

Dependency direction: `apps → render/storage/importers → core`. `core` depends on nothing project-internal. `render` never imports `storage`.

| Module              | Responsibility                                                              |
| ------------------- | --------------------------------------------------------------------------- |
| Engine / CommandBus | Validates and executes commands, produces events, owns LiveState            |
| LibraryService      | Songs CRUD, search, arrangements                                            |
| BibleService        | Translations, reference lookup, verse text, search                          |
| MediaService        | Media import, metadata (duration, size), thumbnails, missing-file detection |
| PlaylistService     | Service plans, items, ordering                                              |
| TimerService        | Countdowns (to clock time / duration), clock, stage timers                  |
| ThemeService        | Themes, per-output looks                                                    |
| OutputManager       | Display detection, output↔display binding, window lifecycle, watchdog       |
| Persistence         | DB access, migrations, autosave, backups, recovery snapshot                 |
| Logging             | Structured rotating log files, crash reports, "copy diagnostics" button     |

## 5. Rendering (ADR-0005)

- Every slide is rendered on a **fixed logical canvas of 1920×1080** and scaled to the output resolution with a CSS transform. Themes use normalized/logical coordinates, so a theme looks the same on 720p, 1080p and 4K.
- **Layers** (bottom to top), each independently clearable:
  1. **Background**: color, image or video.
  2. **Slide**: lyrics, scripture, announcement content.
  3. **Overlay**: logo, countdown, message, lower-third.
- Operator panic actions map to layers: _Clear text_, _Clear background_, _Clear all_, _Logo_, _Black_.
- **Screen mode** (`normal` / `black` / `logo`) hides all layers without clearing them, so a background video keeps running and everything returns instantly. Taking a slide live returns to `normal`; changing only the background does not.
- **Output picture adjustment** (R-OUT-7): per output `fit` (`contain` = keep 16:9, `stretch` = fill), `scale` (overscan compensation) and pixel offsets, applied by `computeCanvasFit` when fitting the 1920×1080 canvas. The canvas itself stays 1920×1080 (ADR-0005).
- Transitions are CSS opacity crossfades (GPU composited). Default: fade 300 ms; cut available.
- **Video** uses the HTML5 `<video>` element with hardware decoding (H.264 baseline guarantee; HEVC/VP9/AV1 where the GPU supports it). Each output window decodes its own video; only the main output plays audio. A failed/unsupported video shows the previous background or black and raises a non-blocking warning, never an error dialog on the output.
- **Media URLs**: renderers load local media only through the `csmedia://media/<mediaId>` protocol served by the main process (with HTTP range support for seeking/looping). Renderers never see file paths and cannot read unregistered files.
- **Media import (M6)**: `MediaService` (main) streams each picked file into `media/<sha256>.<ext>` while hashing it (a file already in the library is not copied twice) and saves a `MediaAsset` with status `pending`. The control window then probes it with Chromium's own decoders (`probe-media.ts`: size, duration, a 320 px JPEG thumbnail) and sends the result back; main validates it with zod, writes `thumbnails/<id>.jpg` and sets status `ok` or `unsupported`. Files that disappear from `media/` are flagged `missing` when the list is loaded. Thumbnails are served as `csmedia://thumb/<mediaId>`. The scheme is CORS-enabled so a video can be drawn to a canvas for its thumbnail. No media decoding happens in main.
- **Video in front (6.3)**: a media item goes live as `presentation.show` with source kind `video` (one slide, so Next/Previous move across it like any item). The slide layer then holds `{kind:'video', mediaId, loop, audio, playback:{playing, positionMs, sync}}`. `video.playback` (play/pause/seek) sets playback and bumps `sync`; every output plays its own copy and jumps to `positionMs` whenever `sync` changes, so outputs stay together without streaming frames. Only the output with role `main` is unmuted (and not in Black/Logo). The control window never decodes the video: it shows the thumbnail and estimates the position from the last `sync` (`use-video-clock.ts`), which also drives "go to the next item when it ends". After a crash a video is not restarted by itself.
- **Announcements (6.4)**: a `slides` playlist item holds `CustomSlide { text, imageId? }`. It goes live as `presentation.show` with source kind `slides`; a picture travels on the presentation slide and the text slide content (`imageId`) and is drawn under the text in the slide layer, so it cross-fades with the slide. `slidesItemCommand` skips empty slides and drops pictures that are missing or not usable, so a broken picture never reaches an output. Announcements use the item theme, else the default text theme.
- **Previews** in the control window use the same `render` components at small scale. Video in previews shows a poster frame plus a progress indicator (no second full decode).
- **Text auto-fit**: shrink-to-fit within the theme's text box with a minimum font size; overflow is flagged in the editor, not discovered live.
- **Timers render locally**: the Engine sends the target timestamp, outputs compute the remaining time from the system clock each frame. No per-second IPC, all outputs stay in sync.

## 6. Outputs and displays (ADR-0006, ADR-0007)

```ts
Output {
  id, name,
  role: 'main' | 'stage' | 'stream',
  enabled: boolean,
  display: DisplayMatch,      // how to find "its" screen again
  lookId: Id,                 // per-output theme/look (stage layout, stream lower-third)
  layers: { background: boolean, slide: boolean, overlay: boolean }, // which layers it shows
  background?: Background     // e.g. stream = solid key color
}
DisplayMatch { label: string, width: number, height: number, boundsHint: Rect }
```

- Outputs are bound to displays by a **fingerprint** (label + resolution + position hint), not by OS index, so they come back correctly after a reboot or re-plug.
- Hot-plug: on `display-removed` the output window is hidden; on `display-added` a matching display gets its output back automatically.
- **Safety rule:** an output is never placed on the display hosting the control window unless the operator explicitly confirms (avoids "projector covers my control screen").
- **Main**: background + slide + overlay.
- **Stage**: layout of widgets: current slide text, next slide text, clock, countdown, operator message. No video background.
- **Stream (ATEM Mini Pro)**: HDMI output with a solid key color background (green or black) and a lower-third style. The ATEM upstream keyer (chroma/luma) removes the background. Full-screen slides on stream = a different look for the same output. NDI with real alpha is a later adapter on the same output abstraction.

## 7. Data model (ADR-0004)

All persisted entities share: `id` (UUID v7), `createdAt`, `updatedAt`, `rev` (int, increments on change), `deletedAt?` (tombstone). These fields exist from day one so the 1.1 web planner sync needs no migration of identities.

```ts
Song {
  title, authors[], copyright?, ccliNumber?, language?, tags[],
  sections: Section[],
  arrangements: Arrangement[], defaultArrangementId,
  themeId?            // optional override
}
Section { id, kind: 'verse'|'pre-chorus'|'chorus'|'bridge'|'intro'|'outro'|'tag'|'other',
          label,      // "Verse 1", "Chorus"
          slides: string[] }   // explicit slide breaks; each string = lines joined by \n
Arrangement { id, name, sequence: SectionId[] }   // e.g. V1 C V2 C B C C

BibleTranslation { abbreviation, name, language, license, source }
Verse (table) { translationId, book (OSIS id e.g. "JHN"), chapter, verse, text }  + FTS5
ScriptureRef { book, chapter, verseFrom, chapterTo?, verseTo? }

MediaAsset { kind: 'image'|'video'|'audio', fileName, storedPath, sha256,
             width?, height?, durationMs?, thumbnailPath, status: 'ok'|'missing'|'unsupported' }

Theme {
  name,
  background: Background,           // { kind:'color', color } | { kind:'image'|'video', mediaId, fit, loop }
  text: TextStyle,                  // font, size, minSize, color, outline, shadow, align, vAlign, lineHeight
  textBox: Rect,                    // logical 1920×1080 coords
  secondaryText?: TextStyle,        // reference line / second translation
  transition: { kind:'fade'|'cut', durationMs }
}
Look { outputRole, themeId?, stageLayout?: StageLayout, lowerThird?: LowerThirdStyle }

Playlist { name, date?, items: PlaylistItem[] }
PlaylistItem =
  | { kind:'song', songId, arrangementId?, themeId? }
  | { kind:'scripture', refs: ScriptureRef[], translationIds: Id[], themeId? }
  | { kind:'media', mediaId, loop, autoAdvance, audio:boolean }
  | { kind:'slides', title, slides: CustomSlide[], themeId? }    // announcements
  | { kind:'countdown', mode:'untilTime'|'duration', target, label?, onEnd:'hold'|'next' }
  | { kind:'header', title }                                     // visual divider
```

**Runtime (not a library entity):**

```ts
LiveState {
  playlistId?, cursor: { itemId, slideIndex },
  layers: { background?: BackgroundContent, slide?: SlideContent, overlay?: OverlayContent },
  liveSnapshot,        // generated slides of the item currently live
  timers: Timer[], stageMessage?: string,
  outputs: Record<OutputId, { status: 'ok'|'restarting'|'no-display' }>
}
```

**Themes in live state:** a live text slide carries its resolved `SlideStyle` (text style, text box, background, transition), so output windows stay pure views and need no library access. The control window resolves item theme → default theme for the item type (`app_meta` keys `theme.default.song|text`) → built-in look. Auto-fit measures in canvas pixels (binary search between max and min size), so every output gets the same size. Fades are CSS cross-fades of the slide layer only.

**Live snapshot rule:** when an item goes live, its generated slides are snapshotted. Editing the song in the library does not change what is on screen until the operator re-takes the item. Prevents surprises mid-song.

## 8. Storage, backup, recovery (ADR-0004)

- **Data folder** (default `%APPDATA%/<app>/`): `library.db` (SQLite, WAL), `media/` (managed copies of imported media, named by hash), `backups/`, `logs/`, `settings.json` (schema-versioned).
- **Media are copied into the library by default.** Volunteers move files around; copies make playlists portable and robust. Reference-in-place is an advanced option.
- **Opening the library** (`openLibrary` in `packages/storage`): integrity check (`quick_check`); a damaged file is moved aside (`library.db.damaged-<time>`) and the newest healthy backup is restored automatically, with a warning in the control window. If the library cannot be opened at all, the live show still works.
- **Songs** (`SongRepository`): one row per song with the validated `Song` JSON plus columns for listing/sync (`title`, `sort_key` = folded title, `rev`, `deleted_at`). Search uses `songs_fts` (FTS5, `unicode61 remove_diacritics 2`; title weighted above authors and lyrics; every typed word matches as a word start). Saves check `rev` to refuse overwriting a newer version. Deletes are tombstones.
- **Schema migrations** are numbered, forward-only, tracked in `PRAGMA user_version`, run in a transaction, and always preceded by an automatic backup. A database from a newer app version is refused, never downgraded.
- **Automatic backups**: SQLite online backup at app start, on clean exit and every 15 min when changed. Retention: last 10 + 7 daily + 8 weekly. Files `backups/library-<UTC time>-<reason>.db`, written to a temp file and renamed. Restore from the UI (Backups panel): confirmation, safety backup, the replaced file is kept as `library.db.before-restore-<time>`, app restarts.
- **Export/import bundle**: zip containing `manifest.json` + JSON entities + media. Used for manual backup, moving playlists between PCs, sharing songs. Own open format, documented in `docs/formats/`.
- **Crash recovery**: LiveState is written (debounced 250 ms, atomically) to `recovery.json` as a `RecoverySnapshot` (`core/recovery.ts`; media by file path because media ids are per run). The file is deleted on a clean exit. On next start after an unclean exit the control window shows "ChurchSlide did not close properly" with **Resume** / **Start fresh**; nothing goes on screen until the operator decides, and taking anything else live dismisses the offer. While the offer is open the old snapshot is kept on disk (a second crash does not lose it). Today it restores text, background and Black/Logo; playlist and cursor are added with M5.
- **Settings** (`settings.json`, `AppSettingsSchema` in `core`): outputs (id, name, role, enabled, display fingerprint, picture adjustment) and logo path. Written atomically (temp file + rename); an unreadable file is renamed to `settings.json.broken-<time>` and defaults are used, so the app always starts.
- **Library editing autosaves**; there is no "unsaved changes" state for volunteers to lose. Undo/redo in editors.

## 9. Command and event system (ADR-0003)

Every operator action, keyboard shortcut, and future remote/MIDI input is a **Command**: a serializable, zod-validated object.

```ts
type Command =
  | { type: 'live.next' } | { type: 'live.prev' }
  | { type: 'live.goto', itemId, slideIndex }
  | { type: 'layer.clear', layer: 'background'|'slide'|'overlay'|'all' }
  | { type: 'timer.start', timerId } | { type: 'stage.message', text }
  | { type: 'playlist.addItem', playlistId, item, index? }
  | ...
```

- `engine.dispatch(cmd, source)` → validation → handler → state change → **Events** (`live.changed`, `output.status`, `library.songUpdated`, ...).
- Outputs and the control UI subscribe to state/events over IPC. Later adapters reuse the exact same contract:
  - **WebSocket/HTTP API** on LAN (remote control, browser stage display, Companion/Stream Deck, camera-control app), PIN-protected, versioned (`/api/v1`).
  - **MIDI**: map notes/CC → commands.
  - **OSC/DMX**: subscribe to events (e.g. song section change → lighting cue).
- Keyboard shortcuts are a mapping table `key → Command` (`core/shortcuts.ts`; defaults F1–F5, B, L; letters are ignored while typing), configurable later.
- **Commands vs. settings:** Commands are _live actions_ (what is on screen). Editing configuration (outputs, picture adjustment, logo file) goes through service calls on the main process (`OutputManager.update`, IPC `outputs.*`), validated with zod and saved to `settings.json`. Remote adapters may expose these later as separate, permission-checked endpoints.
- Engine events today: `command.accepted`, `command.rejected`, `live.changed`.
- Commands today: `slide.showText`, `background.set`, `layer.clear`, `screen.setMode`, `logo.set`, `presentation.show` (item + slide snapshot + index), `presentation.goto`, `presentation.next`, `presentation.previous`. `LiveState.presentation` is the live item with its cursor; Clear text keeps the cursor, free text ends the item. Next/Previous past the ends of an item continue in the service order: the control window turns them into `presentation.show` of the adjacent playable item (`crossItemCommand` in `core/playlist-navigation.ts`), because the Engine holds no library data. External adapters (M-later) will reuse the same pure function in the main process.
- Command log in the diagnostic log (what was pressed when) helps post-service debugging.

## 10. Planner sync (1.1, designed now, built later)

- A small cloud service + web planner owns playlists prepared at home. Desktop pulls on start/when online and caches locally; the service never depends on the network.
- Sync unit = entity with `id`/`rev`/`updatedAt`/`deletedAt`. Conflicts: last-writer-wins per entity, conflict surfaced to the user. Songs can be synced the same way later.
- The planner reuses `core` (schemas, slide generation) and `render` (previews).

## 11. Testing strategy

| Level              | Tool                               | Must cover                                                                                                                                                                                                                                                                                                        |
| ------------------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit               | Vitest                             | Arrangement expansion, slide splitting, auto-fit math, scripture reference parser (EN + SK book names, ranges, cross-chapter), countdown math (target in past, DST, midnight), live navigation state machine (next/prev across items, clears, re-take), command validation, importers (fixture files), migrations |
| Integration        | Vitest + temp SQLite               | Repositories, migrations up from every past version, backup/restore round-trip, export bundle round-trip, FTS search                                                                                                                                                                                              |
| Visual             | Playwright screenshots of `render` | Reference slides per theme/role at 1920×1080 and 1280×720                                                                                                                                                                                                                                                         |
| E2E                | Playwright for Electron            | Launch → add song → go live → output shows text; output renderer crash → respawn with same content; display removed/added; recovery after kill                                                                                                                                                                    |
| Soak / performance | Scripted                           | 2 h loop: video background + slide changes every 5 s on 3 outputs; track dropped frames, memory growth. Run on the Iris Xe laptop before every release                                                                                                                                                            |
| Manual             | Checklist                          | "Sunday checklist" on a real projector + ATEM before each release (in `docs/testing/`)                                                                                                                                                                                                                            |

Rule: anything that decides **what appears on screen** or **whether data survives** must have automated tests before it is merged.

## 12. Non-functional rules

- No auto-update during use; updates are offered only when not live, installed only on explicit click.
- No network calls required for any 1.0 feature.
- Output windows never show OS dialogs, error popups or cursors.
- Startup to usable control window < 5 s on baseline laptop; slide change to visible < 50 ms.
- UI text in English; content (songs, Bible) in any language, full Unicode incl. Slovak diacritics.
