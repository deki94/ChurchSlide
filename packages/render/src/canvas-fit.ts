import type { OutputAdjustment } from '@churchslide/core';

/** Logical canvas size every slide is designed for (ADR-0005). */
export const CANVAS_WIDTH = 1920;
export const CANVAS_HEIGHT = 1080;

export interface CanvasFit {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Fits the logical 1920x1080 canvas into a container (an output or a preview).
 * - `contain` keeps the aspect ratio and centers (letterbox / pillarbox),
 * - `stretch` fills the container,
 * then applies the overscan `scale` and pixel offsets (R-OUT-7).
 */
export function computeCanvasFit(
  containerWidth: number,
  containerHeight: number,
  adjustment?: Partial<OutputAdjustment>,
): CanvasFit {
  if (containerWidth <= 0 || containerHeight <= 0) {
    return { scaleX: 0, scaleY: 0, offsetX: 0, offsetY: 0 };
  }
  const fit = adjustment?.fit ?? 'contain';
  const extra = adjustment?.scale ?? 1;

  let scaleX = containerWidth / CANVAS_WIDTH;
  let scaleY = containerHeight / CANVAS_HEIGHT;
  if (fit === 'contain') {
    scaleX = scaleY = Math.min(scaleX, scaleY);
  }
  scaleX *= extra;
  scaleY *= extra;

  return {
    scaleX,
    scaleY,
    offsetX: (containerWidth - CANVAS_WIDTH * scaleX) / 2 + (adjustment?.offsetX ?? 0),
    offsetY: (containerHeight - CANVAS_HEIGHT * scaleY) / 2 + (adjustment?.offsetY ?? 0),
  };
}
