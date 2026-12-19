# ADR-0005: Slide rendering with HTML/CSS on a fixed 1920x1080 logical canvas

Status: Accepted (2026-12-19)

## Context

Same slide must look the same on projector, stage TV, stream, previews and later the web planner, at any resolution.

## Decision

A shared `render` package renders slides as React components on a 1920x1080 logical canvas scaled by CSS transform. Three layers (background, slide, overlay), each clearable. CSS opacity transitions. Timers rendered locally from target timestamps.

## Alternatives considered

- Canvas/WebGL renderer: more control, but text layout, fonts and accessibility must be reimplemented.
- Per-resolution layouts: duplicated work and inconsistent looks.

## Consequences

- Pixel-consistent previews, straightforward themes.

* Heavy CSS effects must be avoided on output windows to keep frame rate on weak GPUs.
