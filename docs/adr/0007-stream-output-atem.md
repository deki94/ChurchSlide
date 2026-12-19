# ADR-0007: Stream output via HDMI into ATEM Mini Pro with keying; NDI later

Status: Accepted (2026-12-19)

## Context

The church streams through an ATEM Mini Pro with HDMI inputs. Lower thirds must sit on top of the camera picture.

## Decision

The stream output is a normal HDMI output with a solid key color background and a lower-third look; the ATEM upstream keyer (chroma or luma) removes the background. Full-screen slides on stream are just a different look. NDI with real alpha is a later adapter on the same Output abstraction.

## Alternatives considered

- Fill + key on two HDMI outputs: needs two ATEM inputs and a DSK workflow; overkill for now.
- NDI first: requires network/NDI-capable mixer path that the ATEM Mini Pro does not take directly.

## Consequences

- Works with today's hardware. - Key-color edges are slightly less clean than true alpha; avoid key color in text styles.
