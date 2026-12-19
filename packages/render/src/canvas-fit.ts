/** Logical canvas size every slide is designed for (ADR-0005). */
export const CANVAS_WIDTH = 1920;
export const CANVAS_HEIGHT = 1080;

export interface CanvasFit {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Fits the logical 1920x1080 canvas into a container, preserving aspect ratio
 * and centering it (letterbox / pillarbox).
 */
export function computeCanvasFit(containerWidth: number, containerHeight: number): CanvasFit {
  if (containerWidth <= 0 || containerHeight <= 0) {
    return { scale: 0, offsetX: 0, offsetY: 0 };
  }
  const scale = Math.min(containerWidth / CANVAS_WIDTH, containerHeight / CANVAS_HEIGHT);
  return {
    scale,
    offsetX: (containerWidth - CANVAS_WIDTH * scale) / 2,
    offsetY: (containerHeight - CANVAS_HEIGHT * scale) / 2,
  };
}
