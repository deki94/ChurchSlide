import type { CSSProperties } from 'react';
import type { LiveState } from '@churchslide/core';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './canvas-fit';

/** Temporary default text style until themes exist (ROADMAP M4). */
const textStyle: CSSProperties = {
  position: 'absolute',
  inset: 96,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  textAlign: 'center',
  whiteSpace: 'pre-wrap',
  color: '#ffffff',
  fontFamily: '"Segoe UI", "Helvetica Neue", Arial, sans-serif',
  fontSize: 80,
  fontWeight: 600,
  lineHeight: 1.25,
  textShadow: '0 4px 12px rgba(0, 0, 0, 0.8)',
};

export interface SlideViewProps {
  state: LiveState;
}

/**
 * Renders live state on the fixed 1920x1080 logical canvas.
 * Pure function of its props: the same output on projector, previews and (later) web.
 */
export function SlideView({ state }: SlideViewProps) {
  const slide = state.layers.slide;
  return (
    <div
      data-testid="slide-canvas"
      style={{
        position: 'relative',
        width: CANVAS_WIDTH,
        height: CANVAS_HEIGHT,
        overflow: 'hidden',
        background: '#000000',
      }}
    >
      {slide?.kind === 'text' && (
        <div data-layer="slide" style={textStyle}>
          {slide.text}
        </div>
      )}
    </div>
  );
}
