import { describe, expect, it } from 'vitest';
import { mimeTypeForPath, parseRangeHeader } from './http-range';

describe('parseRangeHeader', () => {
  const size = 1000;

  it('returns null without a header', () => {
    expect(parseRangeHeader(null, size)).toBeNull();
    expect(parseRangeHeader('', size)).toBeNull();
    expect(parseRangeHeader('items=0-1', size)).toBeNull();
    expect(parseRangeHeader('bytes=-', size)).toBeNull();
  });

  it('parses an open-ended range (what video elements send first)', () => {
    expect(parseRangeHeader('bytes=0-', size)).toEqual({ start: 0, end: 999 });
    expect(parseRangeHeader('bytes=500-', size)).toEqual({ start: 500, end: 999 });
  });

  it('parses a closed range and clamps the end to the file size', () => {
    expect(parseRangeHeader('bytes=10-19', size)).toEqual({ start: 10, end: 19 });
    expect(parseRangeHeader('bytes=900-5000', size)).toEqual({ start: 900, end: 999 });
  });

  it('parses a suffix range', () => {
    expect(parseRangeHeader('bytes=-100', size)).toEqual({ start: 900, end: 999 });
    expect(parseRangeHeader('bytes=-5000', size)).toEqual({ start: 0, end: 999 });
  });

  it('uses the first range of a multi-range request', () => {
    expect(parseRangeHeader('bytes=0-9, 20-29', size)).toEqual({ start: 0, end: 9 });
  });

  it('reports unsatisfiable ranges', () => {
    expect(parseRangeHeader('bytes=1000-', size)).toBe('unsatisfiable');
    expect(parseRangeHeader('bytes=50-10', size)).toBe('unsatisfiable');
    expect(parseRangeHeader('bytes=-0', size)).toBe('unsatisfiable');
    expect(parseRangeHeader('bytes=0-', 0)).toBe('unsatisfiable');
  });
});

describe('mimeTypeForPath', () => {
  it('maps common video and image extensions case-insensitively', () => {
    expect(mimeTypeForPath('C:\\Media\\Loop.MP4')).toBe('video/mp4');
    expect(mimeTypeForPath('/a/b.webm')).toBe('video/webm');
    expect(mimeTypeForPath('/a/b.mov')).toBe('video/quicktime');
    expect(mimeTypeForPath('/a/logo.PNG')).toBe('image/png');
    expect(mimeTypeForPath('/a/noext')).toBe('application/octet-stream');
  });
});
