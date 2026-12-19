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
