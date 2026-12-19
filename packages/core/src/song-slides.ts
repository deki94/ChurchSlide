import { sectionShortLabel, type Song, type SongSection } from './song';

/** One slide of a song as the operator sees it in the slide grid and as it goes live. */
export interface SongSlide {
  /** Position in the expanded arrangement, from 0. */
  index: number;
  sectionId: string;
  sectionKind: SongSection['kind'];
  /** "Verse 1" */
  sectionLabel: string;
  /** "V1" */
  shortLabel: string;
  /** How many times this section was already sung before (0 = first time). */
  repeat: number;
  /** Slide number inside the section, from 0, and how many slides the section has. */
  slideInSection: number;
  slidesInSection: number;
  text: string;
}

/**
 * Sections in the order they are sung. Unknown arrangement → default arrangement;
 * an empty arrangement → all sections in written order. Missing section ids are skipped.
 */
export function expandArrangement(song: Song, arrangementId?: string): SongSection[] {
  const arrangement =
    song.arrangements.find((candidate) => candidate.id === arrangementId) ??
    song.arrangements.find((candidate) => candidate.id === song.defaultArrangementId);
  const byId = new Map(song.sections.map((section) => [section.id, section]));
  if (!arrangement || arrangement.sequence.length === 0) return [...song.sections];
  return arrangement.sequence.flatMap((id) => {
    const section = byId.get(id);
    return section ? [section] : [];
  });
}

/** Slides of a song in sung order. Empty slides are skipped. */
export function generateSongSlides(song: Song, arrangementId?: string): SongSlide[] {
  const slides: SongSlide[] = [];
  const repeats = new Map<string, number>();
  for (const section of expandArrangement(song, arrangementId)) {
    const repeat = repeats.get(section.id) ?? 0;
    repeats.set(section.id, repeat + 1);
    const texts = section.slides.filter((text) => text.trim().length > 0);
    texts.forEach((text, slideInSection) => {
      slides.push({
        index: slides.length,
        sectionId: section.id,
        sectionKind: section.kind,
        sectionLabel: section.label,
        shortLabel: sectionShortLabel(section),
        repeat,
        slideInSection,
        slidesInSection: texts.length,
        text,
      });
    });
  }
  return slides;
}

/** "V1 C V2 C B C" for display next to an arrangement name. */
export function describeArrangement(song: Song, arrangementId?: string): string {
  return expandArrangement(song, arrangementId).map(sectionShortLabel).join(' ');
}

/**
 * Index of the first slide of the next occurrence of a section (jump buttons, e.g. "C"):
 * the first one after `fromIndex`, otherwise the first one in the song. -1 if absent.
 */
export function findSectionSlide(
  slides: readonly SongSlide[],
  shortLabel: string,
  fromIndex: number,
): number {
  const starts = slides.filter(
    (slide) => slide.shortLabel === shortLabel && slide.slideInSection === 0,
  );
  const after = starts.find((slide) => slide.index > fromIndex);
  return (after ?? starts[0])?.index ?? -1;
}

/**
 * Reads an arrangement typed as short labels ("V1 C V2 C B C") into section ids.
 * Labels are case-insensitive; unknown labels are returned so the editor can point them out.
 */
export function parseArrangementText(
  song: Pick<Song, 'sections'>,
  text: string,
): { sequence: string[]; unknown: string[] } {
  const byLabel = new Map<string, string>();
  for (const section of song.sections) {
    const label = sectionShortLabel(section).toUpperCase();
    if (!byLabel.has(label)) byLabel.set(label, section.id);
  }
  const sequence: string[] = [];
  const unknown: string[] = [];
  for (const token of text.split(/[\s,]+/).filter(Boolean)) {
    const id = byLabel.get(token.toUpperCase());
    if (id) sequence.push(id);
    else unknown.push(token);
  }
  return { sequence, unknown };
}

/** Lines longer than this, or more lines than this, may not fit on a slide (until themes auto-fit, M4). */
export const SLIDE_FIT_LIMITS = { maxLines: 6, maxLineLength: 48 } as const;

/** Rough check for the editor's overflow warning (R-SONG-4). */
export function slideMayOverflow(text: string): boolean {
  const lines = text.split('\n');
  return (
    lines.length > SLIDE_FIT_LIMITS.maxLines ||
    lines.some((line) => line.length > SLIDE_FIT_LIMITS.maxLineLength)
  );
}
