import { describe, expect, it } from 'vitest';
import { DEFAULT_SLIDE_STYLE, type TextSlideContent } from '@churchslide/core';
import { sameSlide } from './SlideLayer';

const slide = (text: string, fontSize = 96): TextSlideContent => ({
  kind: 'text',
  text,
  style: { ...DEFAULT_SLIDE_STYLE, text: { ...DEFAULT_SLIDE_STYLE.text, fontSize } },
});

describe('sameSlide', () => {
  it('treats equal content from a new state push as the same slide (no new fade)', () => {
    expect(sameSlide(slide('a'), slide('a'))).toBe(true);
  });
  it('detects a new text or a new look', () => {
    expect(sameSlide(slide('a'), slide('b'))).toBe(false);
    expect(sameSlide(slide('a'), slide('a', 80))).toBe(false);
    expect(sameSlide(slide('a'), null)).toBe(false);
    expect(sameSlide(null, null)).toBe(true);
  });
});
