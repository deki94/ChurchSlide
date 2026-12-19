# Requirements

> Status: Approved 2026-12-19. Working product name: _ChurchSlide_.
> Architecture: see `ARCHITECTURE.md`. Decisions: `docs/adr/`.

## 1. Purpose

A desktop presentation application for church services and worship nights: song lyrics, Bible verses, media and announcements on several screens at once, including a livestream feed. Functionally comparable to commercial worship presentation software, with its own design, names and file formats.

## 2. Users and context

- **Operators** are volunteers, not technicians. The UI must be obvious, consistent and forgiving.
- **Developer**: one person working with Claude Code. Everything is documented so any new session can continue.
- **Usage**: Sunday services and worship nights; worship nights are streamed live to YouTube.
- **Failure during a service is unacceptable.** Stability beats features.

## 3. Environment

| Item                         | Value                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| OS                           | Windows 11 (1.0). macOS later; nothing may block a Mac port.                                    |
| Production PC                | Windows 11, dedicated GPU (~6 GB VRAM)                                                          |
| Baseline test PC ("weak PC") | HP EliteBook 840 G9, i7-1280P, 32 GB RAM, Intel Iris Xe integrated GPU                          |
| Screens (today)              | 4 via HDMI: operator monitor, projector, singers' TV (stage), Blackmagic ATEM Mini Pro (stream) |
| Network                      | Reliable internet in the venue, but **100 % offline operation required**                        |
| Existing data                | Songs in ProPresenter 7 (exportable to plain text and other formats)                            |
| Languages                    | App UI: English. Content: any language, full Unicode (Slovak, Czech, English, ...)              |

## 4. Typical service flow (primary acceptance scenario)

1. **Countdown to a fixed clock time** (e.g. ends exactly at 10:00, no matter when started), on projector, stage and stream.
2. Announcements (slides with text/images, possibly video).
3. Worship: several songs, arrangements changed on the fly (repeat chorus, skip verse).
4. Sermon with Bible verses (looked up live or prepared).
5. Closing announcements.

Version 1.0 is done when this whole flow runs on the production setup without the old software.

## 5. Version 1.0 scope (deployment release)

### 5.1 Songs

- R-SONG-1 Song = title, authors, copyright, CCLI number (optional), tags, sections (verse, pre-chorus, chorus, bridge, intro, outro, tag, other), each section with explicit slide breaks.
- R-SONG-2 Multiple arrangements per song (ordered list of sections, repeats allowed); default arrangement.
- R-SONG-3 Search by title and lyrics, diacritics-insensitive ("chvala" finds "chvála").
- R-SONG-4 Song editor with live preview and overflow warning (text does not fit).
- R-SONG-5 Import: plain text (incl. ProPresenter 7 text export with section headers), OpenLyrics XML, ChordPro. Bulk import of a folder with an import report.
- R-SONG-6 Chords are not displayed in 1.0 (data may be kept by importers for later stage use).

### 5.2 Bible

- R-BIBLE-1 Import translations offline from Zefania, OSIS, Beblia and OpenSong XML. Store license/source per translation. No copyrighted translation bundled.
- R-BIBLE-2 Reference lookup with English and Slovak book names/abbreviations: `Jn 3:16`, `Ján 3,16-18`, `1Kor 13`, `Ps 23:1-4`, cross-chapter ranges.
- R-BIBLE-3 Full-text search within a translation.
- R-BIBLE-4 Long passages split into multiple slides automatically (by verse, respecting theme text box).
- R-BIBLE-5 Optional second translation shown together with the first.
- R-BIBLE-6 Reference line (e.g. "John 3:16 (NIV)") styled by theme.

### 5.3 Media and announcements

- R-MEDIA-1 Images and videos as backgrounds (video loops seamlessly) and as foreground items (play/pause/seek, optional audio).
- R-MEDIA-2 Media copied into the managed library; missing/unsupported files clearly flagged before going live.
- R-MEDIA-3 Smooth 1080p H.264 playback with text on top on the baseline laptop, on 3 outputs.
- R-MEDIA-4 Announcement items: custom slides with text and images.

### 5.4 Timers

- R-TIME-1 Countdown until a clock time; countdown of a duration; clock.
- R-TIME-2 Configurable end behaviour: hold at 0:00 or advance to next item.
- R-TIME-3 All outputs show identical time (no drift between screens).

### 5.5 Playlist (service plan)

- R-PL-1 Ordered items: song, scripture, media, slides (announcements), countdown, header.
- R-PL-2 Create, reorder (drag and drop), duplicate, save, open playlists; per-item theme override.
- R-PL-3 Live changes during a service: insert a song, change arrangement, skip, jump to any slide.

### 5.6 Operator (control window)

- R-OP-1 Shows: playlist, slide grid of the selected item, **current (live)** and **next** slide preview, output status.
- R-OP-2 Keyboard shortcuts: next/prev slide, next/prev item, clear layers, black, logo; configurable.
- R-OP-3 Panic actions always visible: Clear text, Clear background, Clear all, Logo, Black.
- R-OP-4 Stage message: type text, send to stage display, clear.
- R-OP-5 Editing the library never changes what is currently live until re-taken.

### 5.7 Outputs

- R-OUT-1 At least 3 simultaneous outputs besides the control monitor: **Main** (projector), **Stage** (singers' TV), **Stream** (ATEM).
- R-OUT-2 Each output has its own look/theme and chooses which layers it shows.
- R-OUT-3 Stage: current text, next text, clock, countdown, operator message.
- R-OUT-4 Stream: lower-third text on a solid key-color background for ATEM chroma/luma keying; alternative full-slide look.
- R-OUT-5 Outputs remember their display and restore automatically after reboot/hot-plug; never open on the control display without confirmation.
- R-OUT-6 Output windows: borderless fullscreen, no cursor, no dialogs.
- R-OUT-7 Per-output picture adjustment for older TVs and projectors: keep 16:9 proportions or fill the whole screen, size (overscan compensation) and position nudge, an "Identify screens" action, and the connected screen's name and resolution shown to the operator. (The screen's own resolution is set in Windows display settings; the app shows it but does not change it.)

### 5.8 Themes

- R-THEME-1 Font family, size (+ auto-fit with minimum), color, outline, shadow, alignment, text box position, background (color/image/video), transition (fade/cut + duration).
- R-THEME-2 Theme per item type defaults (songs, scripture, announcements) and per output role.

### 5.9 Reliability (release blockers)

- R-REL-1 Fully offline.
- R-REL-2 Autosave of all edits; no "unsaved changes" state.
- R-REL-3 Automatic backups (start, exit, every 15 min if changed) with retention and restore UI.
- R-REL-4 Output window crash/hang → automatic recovery with same content in < 2 s; control window unaffected.
- R-REL-5 After an unclean exit, offer to resume playlist, position and outputs.
- R-REL-6 A bad media or import file never crashes or freezes the app.
- R-REL-7 Rotating logs + "Copy diagnostics" action.
- R-REL-8 No automatic updates; update only on explicit click while not live.
- R-REL-9 2-hour soak test (video + slide changes on 3 outputs) passes on the baseline laptop without frame drops visible to the eye or unbounded memory growth.

### 5.10 Performance targets

- Startup to usable control window < 5 s (baseline laptop).
- Slide change visible on outputs < 50 ms after keypress (excluding transition).
- Bible reference lookup < 100 ms; song search < 100 ms for 5,000 songs.

## 6. After 1.0 (planned, designed for, not built)

| Version | Feature                                                                                                  |
| ------- | -------------------------------------------------------------------------------------------------------- |
| 1.1     | Web planner: prepare playlists online at home; desktop pulls when online, keeps working offline          |
| 1.x     | Phone/tablet remote over local Wi-Fi; stage display in a browser                                         |
| 1.x     | NDI output with real alpha                                                                               |
| 1.x     | ProPresenter `.pro` importer (optional, isolated)                                                        |
| 1.x     | API.Bible online translations (optional)                                                                 |
| 1.x     | CCLI usage reporting                                                                                     |
| 2.x     | MIDI control, OSC/DMX lighting integration, Stream Deck/Companion, integration with a camera-control app |
| 2.x     | macOS build                                                                                              |
| later   | Chords on stage display                                                                                  |

## 7. Out of scope

- Copying any other product's branding, UI design, names or file formats.
- Audio mixing, recording, streaming encoder (the ATEM handles the stream).
- Cloud-only operation.
