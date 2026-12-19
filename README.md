# Presenter

Church presentation app for services and worship nights: songs, Bible verses, media and
announcements on multiple screens (projector, stage display, livestream).

> Working name. Status: early development (see `ROADMAP.md`).

## Documentation

| File              | Contents                                                     |
| ----------------- | ------------------------------------------------------------ |
| `REQUIREMENTS.md` | What we build, 1.0 scope                                     |
| `ARCHITECTURE.md` | Modules, process model, data model, data flows               |
| `docs/adr/`       | Architecture Decision Records                                |
| `ROADMAP.md`      | Implementation order in small testable steps                 |
| `CLAUDE.md`       | Guide for Claude Code: conventions, commands, current status |

## Getting started (Windows)

1. Install [Node.js LTS](https://nodejs.org/) (22.12 or newer) and [Git](https://git-scm.com/).
2. Enable pnpm: `corepack enable` (or `npm install -g pnpm`).
3. Clone and run:

```
git clone https://github.com/deki94/ChurchPresenter.git
cd ChurchPresenter
pnpm install
pnpm dev
```

The control window opens on the current screen. If a second display is connected, the output
opens fullscreen on it; otherwise it opens as a normal window.

## Scripts

| Command       | Purpose                                                           |
| ------------- | ----------------------------------------------------------------- |
| `pnpm dev`    | Run the desktop app with hot reload                               |
| `pnpm build`  | Production build of the desktop app                               |
| `pnpm test`   | Unit tests (Vitest)                                               |
| `pnpm verify` | Typecheck + lint + format check + tests (run before every commit) |
