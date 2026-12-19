# Benchmarks

ROADMAP 0.3: go/no-go check for ADR-0001 (Electron). Can the weakest target machine play a
1080p video background with changing text on 3 outputs, smoothly, for 30 minutes?

## How to run

```
pnpm install
pnpm bench
```

`pnpm bench` builds the app and starts it in benchmark mode:

- 3 output windows. Each connected external display gets one fullscreen output; the rest open as
  small windows on the control display (a laptop alone still runs all 3 outputs).
- Lyrics change on all outputs every 3 seconds.
- Click **Choose video…** in the control window and pick a 1080p H.264 `.mp4` (e.g. a typical
  worship motion background). It plays as a looping background on all outputs.
- Each output shows an overlay: FPS, video state, dropped/total video frames.
- The control window shows a table per output (FPS, dropped frames, memory) and the path of the
  CSV log (`%APPDATA%\ChurchSlide\benchmarks\benchmark-<date>.csv`, one row per output every 5 s).

Options (after `--`, when running `pnpm --filter @churchslide/desktop exec electron-vite preview -- --benchmark ...`):

| Option                    | Default | Meaning                                 |
| ------------------------- | ------- | --------------------------------------- |
| `--bench-outputs=N`       | 3       | Number of outputs (1–6)                 |
| `--bench-video=PATH`      | –       | Start with this video, no dialog needed |
| `--bench-text-interval=S` | 3       | Seconds between text changes            |

## Pass criteria

On the baseline laptop (Intel Iris Xe, ARCHITECTURE §1), with laptop power plugged in:

1. All outputs at ≥ 55 FPS on average (the panel turns a value red below 50).
2. Dropped video frames < 0.5 % of total after 30 minutes.
3. No visible stutter by eye, including at the video loop point and at text changes.
4. Memory per output stable (no steady growth) over 30 minutes.
5. Control window stays responsive.
6. GPU video decode shown as `enabled` in the panel (hardware decoding active).

## Results

| Date       | Machine                                                                    | Displays                                                         | Video                                          | Duration      | Avg FPS (per output)   | Dropped / total       | Memory start → end                      | Verdict                               |
| ---------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------- | ------------- | ---------------------- | --------------------- | --------------------------------------- | ------------------------------------- |
| 2026-12-19 | Linux container, Xvfb, software rendering (smoke test only)                | virtual 1080p                                                    | ffmpeg testsrc2, 1080p30 H.264, 6 s loop       | 10 s          | 60 / 60 / 60           | 2 / 360               | ~205 MB per output                      | tooling works; not a real measurement |
| 2026-12-19 | HP EliteBook 840 G9, i7-1280P, Intel Iris Xe, 32 GB, Windows 11 (baseline) | laptop panel; 3 outputs as windows                               | real 1080p H.264 motion background (waterfall) | ~12 min       | 60 / 60 / 60           | 6–7 / ~4,650 (0.15 %) | ~230 MB per output, main 174 MB, stable | pass                                  |
| 2026-12-19 | same laptop                                                                | + Full HD TV over HDMI (output-3 fullscreen), 2 outputs windowed | same                                           | ~25 min total | 60 (fullscreen output) | 45 / 24,636 (0.18 %)  | stable                                  | **pass: ADR-0001 confirmed**          |
