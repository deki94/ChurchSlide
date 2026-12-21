import { describe, expect, it } from 'vitest';
import { generateSongSlides } from './song-slides';
import { createSongFromText, parseSongText } from './song-text';

const now = new Date(0);

describe('pasted lyrics (parseSongText)', () => {
  it('reads parts, slides, repeats and details', () => {
    const parsed = parseSongText(
      [
        'Title=Amazing Grace',
        'Author=John Newton',
        'CCLI=22025',
        '',
        '[Verse]',
        'Amazing grace, how sweet the sound',
        'That saved a wretch like me',
        '',
        'I once was lost, but now am found',
        '',
        '[Refrén]',
        'My chains are gone',
        '',
        '[Verse]',
        'Twas grace that taught my heart to fear',
        '',
        '[Refrén]',
        '',
        '[Bridge 1]',
        'The earth shall soon dissolve like snow',
      ].join('\n'),
    );
    expect(parsed.title).toBe('Amazing Grace');
    expect(parsed.authors).toEqual(['John Newton']);
    expect(parsed.ccliNumber).toBe('22025');
    expect(parsed.sections).toEqual([
      {
        kind: 'verse',
        label: 'Verse 1',
        slides: [
          'Amazing grace, how sweet the sound\nThat saved a wretch like me',
          'I once was lost, but now am found',
        ],
      },
      { kind: 'chorus', label: 'Refrén', slides: ['My chains are gone'] },
      { kind: 'verse', label: 'Verse 2', slides: ['Twas grace that taught my heart to fear'] },
      { kind: 'bridge', label: 'Bridge 1', slides: ['The earth shall soon dissolve like snow'] },
    ]);
    expect(parsed.sequence).toEqual([0, 1, 2, 1, 3]);
  });

  it('without part names every block is a verse', () => {
    const parsed = parseSongText('One\ntwo\n\n\nThree\r\nfour\n');
    expect(parsed.sections.map((s) => [s.label, s.slides])).toEqual([
      ['Verse 1', ['One\ntwo']],
      ['Verse 2', ['Three\nfour']],
    ]);
  });

  it('a chorus pasted twice with the same text is sung twice, not stored twice', () => {
    const parsed = parseSongText('[Chorus]\nHallelujah\n\n[Verse 2]\nMore\n\n[Chorus]\nHallelujah');
    expect(parsed.sections).toHaveLength(2);
    expect(parsed.sequence).toEqual([0, 1, 0]);
  });
});

describe('createSongFromText', () => {
  it('makes a valid song whose slides follow the sung order', () => {
    const song = createSongFromText(
      '[Verse 1]\nA\n\n[Chorus]\nC\n\n[Verse 2]\nB\n\n[Chorus]',
      'Fallback',
      now,
    );
    expect(song.title).toBe('Fallback');
    expect(generateSongSlides(song).map((slide) => slide.text)).toEqual(['A', 'C', 'B', 'C']);
  });

  it('empty text gives an empty song to fill in', () => {
    const song = createSongFromText('  ', 'New song', now);
    expect(song.sections).toHaveLength(1);
    expect(song.sections[0]?.slides).toEqual([]);
  });
});
