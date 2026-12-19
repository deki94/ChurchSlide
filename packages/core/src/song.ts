import { z } from 'zod';
import { EntityBaseSchema, newEntityBase } from './entity';
import { newId } from './ids';

export const SectionKindSchema = z.enum([
  'verse',
  'pre-chorus',
  'chorus',
  'bridge',
  'intro',
  'outro',
  'tag',
  'other',
]);
export type SectionKind = z.infer<typeof SectionKindSchema>;

/** Maximum text on one slide; longer text is an import or typing mistake. */
export const MAX_SONG_SLIDE_LENGTH = 2_000;

export const SongSectionSchema = z.object({
  id: z.string().min(1).max(64),
  kind: SectionKindSchema,
  /** Shown to the operator, e.g. "Verse 1", "Chorus". */
  label: z.string().trim().min(1).max(60),
  /** Explicit slide breaks; each string is one slide, lines joined by "\n". */
  slides: z.array(z.string().max(MAX_SONG_SLIDE_LENGTH)),
});
export type SongSection = z.infer<typeof SongSectionSchema>;

export const ArrangementSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(60),
  /** Section ids in the order they are sung; repeats allowed. */
  sequence: z.array(z.string().min(1).max(64)).max(200),
});
export type Arrangement = z.infer<typeof ArrangementSchema>;

export const SongSchema = EntityBaseSchema.extend({
  title: z.string().trim().min(1).max(200),
  authors: z.array(z.string().trim().min(1).max(200)).max(20),
  copyright: z.string().max(500).optional(),
  ccliNumber: z
    .string()
    .regex(/^\d{1,10}$/, 'CCLI number must be digits')
    .optional(),
  language: z.string().max(20).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(50),
  sections: z.array(SongSectionSchema).max(100),
  arrangements: z.array(ArrangementSchema).min(1).max(20),
  defaultArrangementId: z.string().min(1),
  themeId: z.string().optional(),
}).superRefine((song, ctx) => {
  const sectionIds = new Set<string>();
  for (const section of song.sections) {
    if (sectionIds.has(section.id)) {
      ctx.addIssue({ code: 'custom', message: `Duplicate section id ${section.id}` });
    }
    sectionIds.add(section.id);
  }
  const arrangementIds = new Set(song.arrangements.map((arrangement) => arrangement.id));
  if (arrangementIds.size !== song.arrangements.length) {
    ctx.addIssue({ code: 'custom', message: 'Duplicate arrangement id' });
  }
  if (!arrangementIds.has(song.defaultArrangementId)) {
    ctx.addIssue({ code: 'custom', message: 'Default arrangement does not exist' });
  }
  for (const arrangement of song.arrangements) {
    for (const sectionId of arrangement.sequence) {
      if (!sectionIds.has(sectionId)) {
        ctx.addIssue({
          code: 'custom',
          message: `Arrangement "${arrangement.name}" uses a missing section`,
        });
        break;
      }
    }
  }
});
export type Song = z.infer<typeof SongSchema>;

/** Short labels for section kinds, used for jump buttons and arrangement display ("V1 C V2 C B"). */
const KIND_ABBREVIATION: Record<SectionKind, string> = {
  verse: 'V',
  'pre-chorus': 'PC',
  chorus: 'C',
  bridge: 'B',
  intro: 'I',
  outro: 'O',
  tag: 'T',
  other: 'X',
};

/** "Verse 2" → "V2", "Chorus" → "C", "Bridge 1" → "B1". */
export function sectionShortLabel(section: Pick<SongSection, 'kind' | 'label'>): string {
  const number = /(\d+)\s*$/.exec(section.label)?.[1] ?? '';
  return KIND_ABBREVIATION[section.kind] + number;
}

/** Normalizes slide text: unix newlines, no trailing spaces, no blank lines at start or end. */
export function normalizeSlideText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
}

/** Section text as typed in the editor → slides. A blank line starts a new slide. */
export function sectionTextToSlides(text: string): string[] {
  return normalizeSlideText(text)
    .split(/\n\s*\n/)
    .map(normalizeSlideText)
    .filter((slide) => slide.length > 0);
}

/** Inverse of `sectionTextToSlides`. */
export function slidesToSectionText(slides: readonly string[]): string {
  return slides.join('\n\n');
}

export interface NewSongInput {
  title: string;
  authors?: string[];
  copyright?: string;
  ccliNumber?: string;
  language?: string;
  tags?: string[];
  sections?: Omit<SongSection, 'id'>[];
}

/** Creates a valid song with a default arrangement that plays the sections in order. */
export function createSong(input: NewSongInput, now: Date): Song {
  const sections = (input.sections ?? []).map((section) => ({ ...section, id: newId() }));
  const arrangementId = newId();
  return SongSchema.parse({
    ...newEntityBase(now),
    title: input.title,
    authors: input.authors ?? [],
    ...(input.copyright ? { copyright: input.copyright } : {}),
    ...(input.ccliNumber ? { ccliNumber: input.ccliNumber } : {}),
    ...(input.language ? { language: input.language } : {}),
    tags: input.tags ?? [],
    sections,
    arrangements: [
      { id: arrangementId, name: 'Default', sequence: sections.map((section) => section.id) },
    ],
    defaultArrangementId: arrangementId,
  });
}

/** What the library list needs, without sending whole songs around. */
export interface SongSummary {
  id: string;
  title: string;
  authors: string[];
  /** First line of the first slide, to tell songs with similar titles apart. */
  firstLine: string;
  updatedAt: string;
}

export function songSummary(song: Song): SongSummary {
  let firstLine = '';
  outer: for (const section of song.sections) {
    for (const slide of section.slides) {
      const line = slide.split('\n').find((candidate) => candidate.trim().length > 0);
      if (line) {
        firstLine = line.trim();
        break outer;
      }
    }
  }
  return {
    id: song.id,
    title: song.title,
    authors: song.authors,
    firstLine,
    updatedAt: song.updatedAt,
  };
}
