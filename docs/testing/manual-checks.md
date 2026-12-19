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
   (toggle, after "Set logo…"). B and L do nothing while typing in the text box. Taking new text live
   (Ctrl+Enter) leaves Black/Logo.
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
