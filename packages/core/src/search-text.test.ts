import { describe, expect, it } from 'vitest';
import { foldText, searchWords } from './search-text';

describe('search text', () => {
  it('folds case and diacritics', () => {
    expect(foldText('Svätý Pán, Chvála Ťa ĎAKUJEM')).toBe('svaty pan, chvala ta dakujem');
  });
  it('splits a query into words, dropping punctuation', () => {
    expect(searchWords('  Chvála, "Pánovi"!  3:16 ')).toEqual(['chvala', 'panovi', '3', '16']);
    expect(searchWords(' - ')).toEqual([]);
  });
});
