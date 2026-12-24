# Operator window – target layout

Status: accepted as the direction by Deki (2026-12-19). Built step by step in M3–M5; the current
control window is a temporary development panel.

Concept image (generated with Gemini from our brief, refined below):
![Concept](operator-window-concept-gemini.jpg)

## Layout (1920×1080, dark theme)

- **Top bar**: service name · LIVE / EDIT switch · one status pill per output (Projector, Stage TV,
  Stream). A pill turns amber when its screen is disconnected; clicking it opens screen settings.
- **Left column**: Service order (top, with "live" marker and finished items dimmed) and Library
  (bottom, tabs Songs / Bible / Media / Timers, search as you type). The split is resizable; on a
  laptop the Library can be collapsed.
- **Library drawer** (changed 2026-12-20, Deki chose it after the FreeShow review): the Library (Songs, Media,
  Themes) is a drawer along the bottom of the left and middle columns, resizable from its top edge, Hide/Show
  (Ctrl+D), song search Ctrl+F. Size and open state are remembered. The service order has the whole left column;
  the Live column stays full height so the panic buttons never move.
- **Slide cards** show the slide as the output draws it (theme, picture, live background picture or color) with a
  label bar below; song parts have colors (verse blue, pre-chorus teal, chorus magenta, bridge violet, tag
  yellow, intro/outro grey), also on the jump buttons.
- **More from the FreeShow review (2026-12-21)**: New song popup with pasted lyrics (`[Verse 1]`, `[Chorus]`,
  Slovak part names understood); Media tiles pick on click and show on double-click; ◀ Previous / Next ▶ under the
  live preview; Clear buttons bright only while their layer has content; ↑/↓ pick service items (not live).
- **Text** (changed 2026-12-20 at Deki's request, inspired by FreeShow's workflow): there is no free-text box.
  "Add text" under the service order opens a popup (name + text, an empty line starts a new slide) and adds a
  text item to the service; it is shown like a song as a grid of slides. With nothing picked, the middle is
  empty with a short hint.
- **Centre**: title of the selected item, section jump buttons (V1, C1, B, …, with their keys),
  slide grid. Live slide = thick accent frame + "LIVE"; next slide = dashed frame + "NEXT".
  Thumbnail size adjustable (2–5 columns).
- **Right column**: Live projector preview, small Stage TV and Stream previews, stage message field,
  safety controls (always visible, never scroll away).
- **Status bar**: clock, countdown remaining, "Saved · last backup 10:05", outputs connected,
  keyboard hint.

## Refinements to the concept

1. No "Cloud synced" in v1.0 (offline app). Show local save and last backup instead.
2. Colour rules: red only for Clear actions; Black and Logo are toggles: neutral when off,
   amber (Black) / accent (Logo) when on, with a pressed state. One "live" colour (green) everywhere.
3. No duplicated state labels ("LIVE MODE" + "ON AIR"): the LIVE/EDIT switch is enough.
4. No song key in the header (chords are out of scope for v1.0).
5. Show the current background (video/image name + Clear) under the live preview.
6. Service order times are optional planned start times; items without a time show none.
7. Edit mode tints the window frame so nobody edits by accident while live.
8. Must also fit a 1920×1080 laptop at 150 % scaling: minimum font 13 px, Library collapsible,
   previews shrink before the slide grid does.

## FreeShow-style restyle (2026-12-21)

- Colours: dark navy panels (`--bg` #191923, header #12121c, raised #232730), one pink accent for the active
  tab, selection bars and main buttons. Panels sit edge to edge with 1px dividers. Red stays only for Clear.
- Top bar: app name, centred **Show / Edit** tabs with icons (pink underline), one status light per output.
- Left column, no service open (or after the back arrow): **Services** list in folders. Folders open and close,
  hold services and other folders, can be renamed (double-click), moved (drag or ⋮ → Move to) and deleted when
  empty. "New service" / "New folder" create inside the selected folder. New services are named after the day.
- Left column, service open: back arrow, editable name, items with a type icon, pink bar on the selected item
  with icon tools (up, down, duplicate, remove, theme); footer "+ Text" and "Section".
- Centre (Show view): header strip with the item name and author (arrangement on the right), slide grid with
  a chosen number of slides per row (zoom in the bottom toolbar, remembered), jump pills per song part in the
  toolbar. Each card: number on the left, part name in its colour in the middle, a coloured bar underneath,
  green outline + LIVE when on screen.
- Right column: "Output" header (BLACK / LOGO badge), preview edge to edge with a red frame while something is
  on screen, ‹ item name › stepping row, a wide "Clear all" and four tiles (Text F1, Background F2 clear and
  turn red when there is something to clear; Black F4, Logo F5 turn amber when on), the "Next" preview, then
  Screens | Backups tabs.
- Library drawer: icon tabs (Songs, Media, Themes) with a pink underline, a round search box and a hide arrow on
  the right. Left: lists with counts (All songs / In this service / Changed lately; All media / Pictures /
  Videos) and a "+ New song" / "+ New theme" button. Middle: rows Name | First line | Changed, "+" adds to the
  service (double-click too). Right: details of the selected song with "Add to service" and "Edit", or a big
  clock when nothing is selected.
- Edit view: the name is a field in the header strip with "Saved" on the right. Song editor: cards for Song info,
  Parts (each part has a bar in its colour, icon tools) and Order, preview grid on the right that stays in
  view; the toolbar has "+ Verse / + Chorus / …" pills in part colours and "Delete song". Theme and text
  editors use the same frame.
