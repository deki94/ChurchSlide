# ADR-0009: Song import: plain text and open formats first, .pro later

Status: Accepted (2026-12-19)

## Context

Existing songs are in ProPresenter 7, which can export plain text, its own .pro files, bundles and images.

## Decision

1.0 imports plain text (ProPresenter text export, section headers detected), OpenLyrics XML and ChordPro. Import of .pro files may come later as an optional importer, kept isolated in the importers package. We never write or mimic ProPresenter's formats.

## Alternatives considered

- .pro import first: proprietary protobuf format, reverse-engineered schemas, higher legal and maintenance risk.

## Consequences

- Simple, legally clean path. - Text export loses arrangements/themes; the operator reviews imported songs.
