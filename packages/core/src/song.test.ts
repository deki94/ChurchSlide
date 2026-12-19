import { describe, expect, it } from 'vitest';
import { touchEntity } from './entity';
import {
  createSong,
  normalizeSlideText,
  sectionShortLabel,
  sectionTextToSlides,
  slidesToSectionText,
  SongSchema,
  type Song,
} from './song';
import {
  describeArrangement,
  expandArrangement,
  findSectionSlide,
  generateSongSlides,
  parseArrangementText,
  slideMayOverflow,
} from './song-slides';

const now = new Date('2026-12-19T10:00:00Z');

function sampleSong(): Song {
  const song = createSong(
    {
      title: 'Svätý Pán',
      authors: ['Unknown'],
      sections: [
        { kind: 'verse', label: 'Verse 1', slides: ['V1 a\nV1 b', 'V1 c'] },
        { kind: 'chorus', label: 'Chorus', slides: ['C a'] },
        { kind: 'verse', label: 'Verse 2', slides: ['V2 a'] },
        { kind: 'bridge', label: 'Bridge', slides: ['B a', '   '] },
      ],
    },
    now,
  );
  const [v1, c, v2, b] = song.sections.map((section) => section.id) as [
    string,
    string,
    string,
    string,
  ];
  return {
    ...song,
    arrangements: [
      ...song.arrangements,
      { id: 'live', name: 'Sunday', sequence: [v1, c, v2, c, b, c, c] },
    ],
  };
}

describe('song model', () => {
  it('createSong makes a valid entity with a default arrangement in written order', () => {
    const song = createSong(
      { title: 'Test', sections: [{ kind: 'verse', label: 'Verse 1', slides: ['x'] }] },
      now,
    );
    expect(SongSchema.safeParse(song).success).toBe(true);
    expect(song.rev).toBe(1);
    expect(song.createdAt).toBe(now.toISOString());
    expect(song.arrangements[0]?.sequence).toEqual([song.sections[0]?.id]);
    expect(song.defaultArrangementId).toBe(song.arrangements[0]?.id);
  });

  it('rejects arrangements that point to missing sections and a missing default', () => {
    const song = sampleSong();
    expect(SongSchema.safeParse(song).success).toBe(true);
    const broken = {
      ...song,
      arrangements: [{ id: 'a', name: 'X', sequence: ['nope'] }],
      defaultArrangementId: 'a',
    };
    expect(SongSchema.safeParse(broken).success).toBe(false);
    expect(SongSchema.safeParse({ ...song, defaultArrangementId: 'missing' }).success).toBe(false);
  });

  it('rejects a song without title and a non-numeric CCLI number', () => {
    const song = sampleSong();
    expect(SongSchema.safeParse({ ...song, title: '  ' }).success).toBe(false);
    expect(SongSchema.safeParse({ ...song, ccliNumber: 'abc' }).success).toBe(false);
  });

  it('touchEntity bumps rev and updatedAt', () => {
    const song = sampleSong();
    const later = new Date('2026-12-20T08:00:00Z');
    const touched = touchEntity(song, later);
    expect(touched.rev).toBe(2);
    expect(touched.updatedAt).toBe(later.toISOString());
    expect(touched.createdAt).toBe(song.createdAt);
  });

  it('short labels', () => {
    expect(sectionShortLabel({ kind: 'verse', label: 'Verse 2' })).toBe('V2');
    expect(sectionShortLabel({ kind: 'chorus', label: 'Chorus' })).toBe('C');
    expect(sectionShortLabel({ kind: 'pre-chorus', label: 'Pre-Chorus 1' })).toBe('PC1');
    expect(sectionShortLabel({ kind: 'verse', label: 'Sloha 3' })).toBe('V3');
  });

  it('section text ↔ slides: blank line = new slide, whitespace cleaned', () => {
    const text = '\r\nLine 1  \r\nLine 2\r\n\r\n\r\nLine 3\n   \nLine 4\n\n';
    expect(sectionTextToSlides(text)).toEqual(['Line 1\nLine 2', 'Line 3', 'Line 4']);
    expect(sectionTextToSlides(slidesToSectionText(['a\nb', 'c']))).toEqual(['a\nb', 'c']);
    expect(normalizeSlideText('\n\nČo ďalej?  \n')).toBe('Čo ďalej?');
    expect(sectionTextToSlides('   ')).toEqual([]);
  });
});

describe('slide generation', () => {
  it('expands the chosen arrangement with repeats', () => {
    const song = sampleSong();
    expect(describeArrangement(song, 'live')).toBe('V1 C V2 C B C C');
    expect(describeArrangement(song)).toBe('V1 C V2 B');
  });

  it('falls back to the default arrangement and skips missing sections', () => {
    const song = sampleSong();
    expect(expandArrangement(song, 'unknown').map((s) => s.label)).toEqual([
      'Verse 1',
      'Chorus',
      'Verse 2',
      'Bridge',
    ]);
    const withGap = {
      ...song,
      arrangements: [{ id: 'x', name: 'X', sequence: ['gone', song.sections[1]?.id ?? ''] }],
      defaultArrangementId: 'x',
    };
    expect(expandArrangement(withGap).map((s) => s.label)).toEqual(['Chorus']);
  });

  it('an empty arrangement plays all sections in written order', () => {
    const song = sampleSong();
    const empty = {
      ...song,
      arrangements: [{ id: 'e', name: 'Empty', sequence: [] }],
      defaultArrangementId: 'e',
    };
    expect(expandArrangement(empty)).toHaveLength(4);
  });

  it('generates slides with section info, repeat counter and skips empty slides', () => {
    const slides = generateSongSlides(sampleSong(), 'live');
    expect(slides.map((s) => s.text)).toEqual([
      'V1 a\nV1 b',
      'V1 c',
      'C a',
      'V2 a',
      'C a',
      'B a',
      'C a',
      'C a',
    ]);
    expect(slides.map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(slides[1]).toMatchObject({
      shortLabel: 'V1',
      slideInSection: 1,
      slidesInSection: 2,
      repeat: 0,
    });
    expect(slides[5]).toMatchObject({ shortLabel: 'B', slidesInSection: 1 });
    expect(slides.filter((s) => s.shortLabel === 'C').map((s) => s.repeat)).toEqual([0, 1, 2, 3]);
  });

  it('a song without sections has no slides', () => {
    expect(generateSongSlides(createSong({ title: 'Empty' }, now))).toEqual([]);
  });

  it('findSectionSlide jumps to the next occurrence, wrapping to the first', () => {
    const slides = generateSongSlides(sampleSong(), 'live');
    expect(findSectionSlide(slides, 'C', 0)).toBe(2);
    expect(findSectionSlide(slides, 'C', 2)).toBe(4);
    expect(findSectionSlide(slides, 'C', 7)).toBe(2);
    expect(findSectionSlide(slides, 'V2', 5)).toBe(3);
    expect(findSectionSlide(slides, 'PC', 0)).toBe(-1);
  });
});

describe('arrangement text and overflow', () => {
  it('parses short labels case-insensitively and reports unknown ones', () => {
    const song = sampleSong();
    const [v1, c, v2] = song.sections.map((s) => s.id);
    expect(parseArrangementText(song, 'v1 C, V2  c X9')).toEqual({
      sequence: [v1, c, v2, c],
      unknown: ['X9'],
    });
    expect(parseArrangementText(song, '   ')).toEqual({ sequence: [], unknown: [] });
  });

  it('flags slides with too many or too long lines', () => {
    expect(slideMayOverflow('short\nlines')).toBe(false);
    expect(slideMayOverflow('1\n2\n3\n4\n5\n6\n7')).toBe(true);
    expect(slideMayOverflow('x'.repeat(60))).toBe(true);
  });
});
