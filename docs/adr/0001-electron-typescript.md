# ADR-0001: Electron + TypeScript + React as application platform

Status: Accepted (2026-12-19). Confirmed by the ROADMAP 0.3 benchmark on the baseline laptop (docs/testing/benchmarks.md).

## Context

Need smooth video with text on top on a weak Intel Iris Xe laptop, 4 simultaneous screens, fault isolation, fast development with an AI assistant, Windows now and macOS later, plus a future web planner and phone remote.

## Decision

Electron (pinned version) with TypeScript (strict) and React. Slides are rendered with HTML/CSS; video uses Chromium's hardware-accelerated HTML5 video.

## Alternatives considered

- **.NET 10 + Avalonia 12**: native and lean, but no free first-class video player (MediaPlayer is a paid Pro component); LibVLC embeds a native window that is hard to draw text over; web parts would need a second renderer.
- **Qt 6 / QML (C++)**: best raw performance, but hard crashes, slower AI-assisted development, LGPL/commercial licensing, web parts separate.
- **Tauri**: uses the OS webview (Edge WebView2 / Safari WebKit), so codecs and rendering differ per platform and version is not under our control.

## Consequences

- One language and one slide renderer across desktop, planner, remote and browser stage display.
- Per-window process isolation.

* Higher memory use (~300-600 MB). Electron must be upgraded deliberately and re-tested.
* Native features (NDI, MIDI) need native Node modules.
