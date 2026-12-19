import { describe, expect, it } from 'vitest';
import { computeCanvasFit } from './canvas-fit';

describe('computeCanvasFit', () => {
  it('scales 1:1 on a 1920x1080 output', () => {
    expect(computeCanvasFit(1920, 1080)).toEqual({ scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 });
  });

  it('scales down for 1280x720 without offsets', () => {
    expect(computeCanvasFit(1280, 720)).toEqual({
      scaleX: 2 / 3,
      scaleY: 2 / 3,
      offsetX: 0,
      offsetY: 0,
    });
  });

  it('letterboxes on a 4:3 projector (1024x768)', () => {
    const fit = computeCanvasFit(1024, 768);
    expect(fit.scaleX).toBeCloseTo(1024 / 1920);
    expect(fit.scaleY).toBe(fit.scaleX);
    expect(fit.offsetX).toBe(0);
    expect(fit.offsetY).toBeCloseTo((768 - 1080 * (1024 / 1920)) / 2);
  });

  it('centers horizontally on an ultra-wide output', () => {
    const fit = computeCanvasFit(3840, 1080);
    expect(fit.scaleX).toBe(1);
    expect(fit.offsetX).toBe(960);
  });

  it('stretches to fill a 1366x768 TV in stretch mode', () => {
    const fit = computeCanvasFit(1366, 768, { fit: 'stretch' });
    expect(fit.scaleX).toBeCloseTo(1366 / 1920);
    expect(fit.scaleY).toBeCloseTo(768 / 1080);
    expect(fit.offsetX).toBeCloseTo(0);
    expect(fit.offsetY).toBeCloseTo(0);
  });

  it('shrinks and centers for overscan compensation, then applies offsets', () => {
    const fit = computeCanvasFit(1920, 1080, { scale: 0.9, offsetX: 10, offsetY: -6 });
    expect(fit.scaleX).toBeCloseTo(0.9);
    expect(fit.offsetX).toBeCloseTo(96 + 10);
    expect(fit.offsetY).toBeCloseTo(54 - 6);
  });

  it('returns zero scale for an empty container', () => {
    expect(computeCanvasFit(0, 500).scaleX).toBe(0);
  });
});
