import { newId } from './ids';
import { createSong, normalizeSlideText, SongSchema, type SectionKind, type Song } from './song';

/** Words that mark a song part in pasted lyrics (English and Slovak). */
const KIND_WORDS: [RegExp, SectionKind][] = [
  [/^(pre-?chorus|pre-?refr[eé]n|predrefr[eé]n)/i, 'pre-chorus'],
  [/^(chorus|refrain|refr[eé]n)/i, 'chorus'],
  [/^(verse|sloha|strofa)/i, 'verse'],
  [/^(bridge|most|prechod)/i, 'bridge'],
  [/^(intro|úvod|uvod)/i, 'intro'],
  [/^(outro|ending|záver|zaver|koniec)/i, 'outro'],
  [/^(tag|coda|kóda|koda)/i, 'tag'],
];

function kindOf(label: string): SectionKind {
  return KIND_WORDS.find(([pattern]) => pattern.test(label.trim()))?.[1] ?? 'other';
}

const KIND_NAME: Record<SectionKind, string> = {
  verse: 'Verse',
  'pre-chorus': 'Pre-chorus',
  chorus: 'Chorus',
  bridge: 'Bridge',
  intro: 'Intro',
  outro: 'Outro',
  tag: 'Tag',
  other: 'Part',
};

export interface ParsedSongText {
  title: string | null;
  authors: string[];
  copyright: string | null;
  ccliNumber: string | null;
  sections: { kind: SectionKind; label: string; slides: string[] }[];
  /** Order the parts are sung in (indexes into `sections`); repeated parts appear again. */
  sequence: number[];
}

function splitSlides(lines: string[]): string[] {
  return lines
    .join('\n')
    .split(/\n[ \t]*\n/)
    .map(normalizeSlideText)
    .filter((slide) => slide !== '');
}

/**
 * Pasted lyrics → song parts. `[Verse 1]`, `[Chorus]` … on their own line start a part
 * (English or Slovak names); an empty line starts a new slide inside a part. A part named
 * again without new text (or with the same text) is sung again. Text without any `[…]`
 * becomes one verse per block. Lines like `Title=…`, `Author=…`, `CCLI=…`, `Copyright=…`
 * at the top fill in the song details.
 */
export function parseSongText(text: string): ParsedSongText {
  const result: ParsedSongText = {
    title: null,
    authors: [],
    copyright: null,
    ccliNumber: null,
    sections: [],
    sequence: [],
  };
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: { label: string | null; lines: string[] }[] = [];
  let current: { label: string | null; lines: string[] } | null = null;

  for (const raw of lines) {
    const line = raw.trimEnd();
    const meta = /^(title|author|authors|ccli|copyright)\s*=\s*(.*)$/i.exec(line.trim());
    if (meta && !current?.lines.some((l) => l.trim() !== '')) {
      const key = meta[1]?.toLowerCase();
      const value = (meta[2] ?? '').trim();
      if (key === 'title') result.title = value || null;
      else if (key === 'author' || key === 'authors') {
        result.authors = value
          .split(/[,;]/)
          .map((a) => a.trim())
          .filter(Boolean);
      } else if (key === 'ccli') result.ccliNumber = value || null;
      else result.copyright = value || null;
      continue;
    }
    const label = /^\s*\[([^\]]{1,60})\]\s*$/.exec(line)?.[1];
    if (label !== undefined) {
      current = { label: label.trim(), lines: [] };
      blocks.push(current);
      continue;
    }
    if (!current) {
      current = { label: null, lines: [] };
      blocks.push(current);
    }
    current.lines.push(line);
  }

  const counts = new Map<SectionKind, number>();
  const nextLabel = (kind: SectionKind) => {
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    return `${KIND_NAME[kind]} ${n}`;
  };
  const addSection = (kind: SectionKind, label: string, slides: string[]) => {
    result.sections.push({ kind, label, slides });
    result.sequence.push(result.sections.length - 1);
  };

  for (const block of blocks) {
    const slides = splitSlides(block.lines);
    if (block.label === null) {
      // No part names: every block of text (separated by an empty line) is a verse.
      for (const slide of slides) addSection('verse', nextLabel('verse'), [slide]);
      continue;
    }
    const kind = kindOf(block.label);
    const sameName = result.sections.findIndex(
      (s) => s.label.toLowerCase() === block.label?.toLowerCase(),
    );
    const sameText = result.sections.findIndex(
      (s) => s.kind === kind && slides.length > 0 && s.slides.join('\n\n') === slides.join('\n\n'),
    );
    const repeat = slides.length === 0 && sameName >= 0 ? sameName : sameText;
    if (repeat >= 0) {
      result.sequence.push(repeat);
      continue;
    }
    if (slides.length === 0) continue;
    // "[Verse]" without a number is numbered; other names stay as typed ("Refrén", "Chorus 2").
    const label = kind === 'verse' && !/\d/.test(block.label) ? nextLabel('verse') : block.label;
    if (kind === 'verse' && /\d/.test(block.label))
      counts.set('verse', (counts.get('verse') ?? 0) + 1);
    addSection(kind, label, slides);
  }
  return result;
}

/** A new song from pasted lyrics, with an arrangement in the sung order. */
export function createSongFromText(text: string, fallbackTitle: string, now: Date): Song {
  const parsed = parseSongText(text);
  const song = createSong(
    {
      title: parsed.title ?? (fallbackTitle.trim() || 'New song'),
      authors: parsed.authors,
      ...(parsed.copyright ? { copyright: parsed.copyright } : {}),
      ...(parsed.ccliNumber ? { ccliNumber: parsed.ccliNumber } : {}),
      sections:
        parsed.sections.length > 0
          ? parsed.sections
          : [{ kind: 'verse', label: 'Verse 1', slides: [] }],
    },
    now,
  );
  if (parsed.sections.length === 0) return song;
  const ids = song.sections.map((section) => section.id);
  const arrangementId = newId();
  return SongSchema.parse({
    ...song,
    arrangements: [
      {
        id: arrangementId,
        name: 'Default',
        sequence: parsed.sequence.flatMap((index) => (ids[index] ? [ids[index]] : [])),
      },
    ],
    defaultArrangementId: arrangementId,
  });
}
