import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH, computeCanvasFit } from './canvas-fit';

export interface FittedCanvasProps {
  children: ReactNode;
}

/**
 * Scales a 1920x1080 child to fill its parent element, preserving aspect ratio.
 * The parent must have a definite size.
 */
export function FittedCanvas({ children }: FittedCanvasProps) {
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

  const fit = computeCanvasFit(size.width, size.height);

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
          transform: `scale(${fit.scale})`,
          transformOrigin: '0 0',
        }}
      >
        {children}
      </div>
    </div>
  );
}
