import { describe, expect, it } from 'vitest';
import { computeCanvasFit } from './canvas-fit';

describe('computeCanvasFit', () => {
  it('scales 1:1 on a 1920x1080 output', () => {
    expect(computeCanvasFit(1920, 1080)).toEqual({ scale: 1, offsetX: 0, offsetY: 0 });
  });

  it('scales down for 1280x720 without offsets', () => {
    expect(computeCanvasFit(1280, 720)).toEqual({ scale: 2 / 3, offsetX: 0, offsetY: 0 });
  });

  it('pillarboxes on a 4:3 projector (1024x768)', () => {
    const fit = computeCanvasFit(1024, 768);
    expect(fit.scale).toBeCloseTo(1024 / 1920);
    expect(fit.offsetX).toBe(0);
    expect(fit.offsetY).toBeCloseTo((768 - 1080 * (1024 / 1920)) / 2);
  });

  it('centers horizontally on an ultra-wide output', () => {
    const fit = computeCanvasFit(3840, 1080);
    expect(fit.scale).toBe(1);
    expect(fit.offsetX).toBe(960);
  });

  it('returns zero scale for an empty container', () => {
    expect(computeCanvasFit(0, 500).scale).toBe(0);
  });
});
