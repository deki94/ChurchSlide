# Manual checks on real hardware

Run `pnpm dev` (or the installer later) with the real screens connected. Tick each item.

## M1 – Engine and outputs

1. **Output placement**: with a projector/TV connected, the Main output opens fullscreen on it, not on the
   control screen. No mouse cursor on the output.
2. **Screens panel** shows the screen name and resolution (e.g. `LG TV · 1920×1080`).
3. **Identify screens**: each output shows its name in a blue frame for 4 seconds.
4. **Picture adjustment** (Adjust): "Fill the whole screen" removes black bars on non-16:9 TVs; Size below
   100 % brings a cut-off picture back; arrows move it. Settings survive an app restart.
5. **Unplug the HDMI cable** while text is shown: the app keeps running, the output shows
   "Screen not connected" (in `pnpm dev` it moves to a small window). **Plug it back**: the output returns
   fullscreen to the same screen within ~1 s, with the same text.
6. **Panic actions**: F1 Clear text, F2 Clear background, F3 Clear all, F4/B Black (toggle), F5/L Logo
   (toggle, after "Set logo…"). B and L do nothing while typing in a text field. Taking a slide live
   leaves Black/Logo.
7. **Crash recovery**: in Task Manager, end the output's renderer process (or close the output window with
   Alt+F4): it comes back within ~2 s with the same content; the control window is unaffected.
8. **Copy diagnostics**: paste into a text editor; it lists versions, displays, outputs and recent log lines.

## M2 – Storage, backups, recovery

1. **Resume after a crash**: show some text, press Black, then end `ChurchSlide.exe` in Task Manager
   (or pull the laptop's power if you dare). Start again: a blue bar says "ChurchSlide did not close
   properly"; the screens stay empty until you press **Resume**, then text and Black come back.
2. **Start fresh**: repeat the crash, press **Start fresh** (or just show new text): the bar disappears and
   the old content is not shown.
3. **Normal close**: close the app normally and start again: no blue bar.
4. **Backups**: Backups → Show lists "App start" backups; **Back up now** adds one. The files are in
   `%APPDATA%\ChurchSlide\backups`.
5. **Restore**: press Restore on an older backup → confirmation dialog → the app restarts by itself.

## M3 – Songs (3.1–3.4)

1. **New song** (Library → Songs): the window switches to Edit (purple frame). Type a title, lyrics with
   Slovak diacritics, an empty line between lines makes a new slide. Add a Chorus, type the order
   `V1 C V2 C`. "Saved" appears by itself; there is no Save button.
2. **Search**: type `svaty` – songs with "Svätý" are found; searching words from the lyrics works too.
3. **Live**: switch to Live, click a slide – it is on the projector. Buttons V1 / C / V2 jump to that part;
   pressing C again goes to the next chorus.
4. **Long lines**: a slide with more than 6 lines or very long lines shows "May not fit" in the preview.
   Check on the projector whether such slides really are too big – this tells us the right limits for M4.
5. Close and start the app: songs are still there.

## M3 – 3.5 Song live with keyboard (projector test)

1. Click a slide of a song: it is on the projector, the card has a green frame and "LIVE".
2. **Space / → / ↓ / Page Down** = next slide, **← / ↑ / Page Up** = previous. Try it with a presentation
   clicker (they send Page Up/Down). Holding a key down does not skip slides.
3. Repeated chorus: only the chorus you are on is marked LIVE, not all of them.
4. **F1** (Clear text): the card says "CLEARED"; the next key press shows the following slide.
5. While typing in the search box or the editor, Space and arrows type normally and do not change slides.
6. Kill the app while a song is live, start again, **Resume**: the same song and slide come back.

## M4 – Themes (projector test)

1. Library → **Themes**: "Lyrics" is the default for songs and text. **New theme** makes a copy.
2. Change font, size, color, outline, shadow, text box and position: the preview follows at once; "Saved"
   appears by itself. **Use for songs** / **Use for text** makes it the default.
3. Song editor (Edit) → **Theme**: choose a theme for one song only.
4. On the projector: long verses get smaller automatically but never below "Smallest size". Tell me the
   smallest size that is still readable from the last row – that becomes the default.
5. Text over a background video: outline 2–4 and shadow keep text readable.
6. **Fade**: slides cross-fade (300 ms default). Check that the fade looks smooth on the projector and the
   laptop with Iris Xe; set **Cut** if not.

## M5 – Service order (5.1–5.2)

1. **Service order → New**: a service for today appears. Rename it, change the date.
2. Type a section name (e.g. "Worship") and press Enter. Add songs with **+** in the library.
3. Reorder by **dragging** items, or select an item and use ↑ / ↓. **Duplicate** and **Remove** work.
4. Selected song item → **theme** drop-down: a different theme only for this service.
5. Click a song item, take a slide live: the item gets a green frame and ▶.
6. Close and start the app: the same service opens with the same order.

## M5 – 5.3 Through the whole service (projector test)

1. Service with: Song A, a section header, Song B. Take the first slide of Song A live.
2. Keep pressing **Space** (or the clicker): after the last slide of Song A comes the first slide of Song B;
   the middle column switches to Song B by itself. Headers are skipped.
3. **←** at the first slide of Song B goes back to the last slide of Song A.
4. The **Next** box under the live preview always shows what comes next, including "Next · Song B".
5. Edit a song that is live (Edit mode): the projector does not change until you click a slide again.

## M6 – Media backgrounds (6.1–6.2, projector test)

1. **Library → Media → Add pictures and videos**: pick a few photos and a background video (MP4). Previews
   appear after a moment; videos show their length.
2. Add the same file again: it is not added twice ("already in the library").
3. Click a picture: it fills the projector behind the text. The tile gets a green frame.
4. Click a video: it plays in a loop. Watch the loop point on the projector and the laptop with Iris Xe –
   there should be no black flash or stutter when it starts over.
5. Take song slides live over the video: the text stays on top and readable.
6. A file the computer cannot play (e.g. a .mov with an unusual codec) shows "(cannot be played)" and cannot
   be clicked.

## M6 – 6.3 Video in the service (projector + sound test)

1. Open a service. **Library → Media**: press **+** on a video. It appears in the service order as "▶ name".
2. Click the item, then **Play from the start**. The video plays in front on the projector, the live preview
   shows its picture.
3. **Sound** comes only from the computer's audio output once (not doubled), even with the stage TV and ATEM
   connected. Tell me which output device the church uses (HDMI to projector, or the sound desk).
4. **Pause / Play** and dragging the position bar: the projector, stage TV and ATEM stay in step.
5. **Black**: picture and sound go away; back to normal, the video is still running.
6. Tick **Go to the next item when it ends**: at the end the next item goes live by itself.
7. Space / clicker during a video goes to the next item.

## M6 – 6.4 Announcements (projector test)

1. Service order → **Add announcement**. Switch to **Edit**: set a title, type text on slide 1, **Add slide**
   and pick a picture for slide 2 (add pictures in Library → Media first). A slide can have text, a picture or
   both.
2. Back in **Live**: click a slide, then Space / clicker moves through them and on to the next item.
3. On the projector a picture fills the whole screen; posters made in 16:9 (1920×1080) fit exactly. Check that
   text on top of a picture is readable with your theme.
4. Close and start the app: the announcement is still in the service.

## Text like FreeShow (2026-12-20)

1. Start the app: the middle is empty with a hint, the Library has no Text tab.
2. Service order → **Add text**: give a name, type or paste text; an empty line starts a new slide (the popup
   counts the slides). **Create** adds it to the service and shows the slides; click one to show it.
3. **Esc** or **Cancel** closes the popup without adding anything.

## FreeShow-inspired changes (2026-12-21)

1. **Library drawer** at the bottom: drag its top edge to resize, **Hide** / Ctrl+D hides it, Ctrl+F jumps to
   the song search. Size and state are kept after a restart.
2. **Slide cards** look like the projector (theme, picture); song parts have colored bars (verse blue, chorus
   magenta, bridge violet …), also on the V1 / C / V2 buttons.
3. **New song**: paste lyrics with `[Verse 1]`, `[Chorus]` / `[Refrén]` lines; an empty line starts a new slide;
   a part named again is sung again. Empty lyrics → empty song in Edit.
4. **Media**: one click picks a picture or video (blue frame), double-click or **Show behind text** puts it on
   screen.
5. **◀ Previous / Next ▶** under the live preview work like the clicker. Clear buttons are bright red only while
   there is something to clear.
6. **↑ / ↓** pick the previous / next item of the service without showing it; ←/→, Space, Page Up/Down still
   move slides (clickers unchanged).

## Countdown (M7, 2026-12-24)

1. Service order → **Countdown**: it counts to the next full hour. Set **Ends at** to a time 3–4 minutes ahead,
   type "Service starts in" in **Text above**, add a text item after it.
2. **▶ Start**: projector, preview and the other screens show the same second (compare with a phone clock: it
   reaches 0:00 exactly at the set time, not a second early or late).
3. With **Go to the next item at 0:00** on, the next item goes live by itself at 0:00; with it off the screens
   stay at 0:00.
4. **For minutes** (e.g. 2) counts from the moment you press Start. **Clock** shows the time of day.
5. Close the app with a countdown live and start it again: **Resume** continues the same countdown.
6. **Edit** tab on a countdown: add Text / Countdown / Clock / Picture, drag objects and their corners, change
   font, size and colour, set a background picture; write `{countdown}` or `{clock}` inside any text. After
   **Start again** the projector looks exactly like the editor.
