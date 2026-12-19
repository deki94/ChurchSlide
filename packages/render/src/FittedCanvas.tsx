import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { OutputAdjustment } from '@churchslide/core';
import { CANVAS_HEIGHT, CANVAS_WIDTH, computeCanvasFit } from './canvas-fit';

export interface FittedCanvasProps {
  children: ReactNode;
  /** Output picture adjustment (fit mode, overscan scale, offsets). Previews omit it. */
  adjustment?: OutputAdjustment;
}

/**
 * Scales a 1920x1080 child to fit its parent element (see computeCanvasFit).
 * The parent must have a definite size.
 */
export function FittedCanvas({ children, adjustment }: FittedCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fit = computeCanvasFit(size.width, size.height, adjustment);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        background: '#000',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: fit.offsetX,
          top: fit.offsetY,
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
          transform: `scale(${fit.scaleX}, ${fit.scaleY})`,
          transformOrigin: '0 0',
        }}
      >
        {children}
      </div>
    </div>
  );
}
