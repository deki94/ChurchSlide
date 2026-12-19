import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { SlideStyle } from '@churchslide/core';
import { findFittingSize } from './auto-fit';

const JUSTIFY: Record<SlideStyle['text']['verticalAlign'], CSSProperties['justifyContent']> = {
  top: 'flex-start',
  middle: 'center',
  bottom: 'flex-end',
};

function hexWithOpacity(hex: string, opacity: number): string {
  const alpha = Math.round(Math.min(Math.max(opacity, 0), 1) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${alpha}`;
}

export function textCss(style: SlideStyle['text']): CSSProperties {
  const { outline, shadow } = style;
  return {
    margin: 0,
    width: '100%',
    fontFamily: `"${style.fontFamily}", "Segoe UI", Arial, sans-serif`,
    fontWeight: style.fontWeight,
    fontStyle: style.italic ? 'italic' : 'normal',
    fontSize: style.fontSize,
    color: style.color,
    lineHeight: style.lineHeight,
    textAlign: style.align,
    textTransform: style.uppercase ? 'uppercase' : 'none',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    // The stroke is centred on the glyph edge; painting it under the fill makes `width` visible.
    WebkitTextStroke: outline.width > 0 ? `${outline.width * 2}px ${outline.color}` : undefined,
    paintOrder: 'stroke fill',
    textShadow:
      shadow.opacity > 0
        ? `0 ${shadow.offsetY}px ${shadow.blur}px ${hexWithOpacity(shadow.color, shadow.opacity)}`
        : 'none',
  };
}

interface TextLayerProps {
  text: string;
  style: SlideStyle;
  /** `data-layer` value; the outgoing slide of a fade is marked differently. */
  layerName?: string;
}

/**
 * Text of a slide inside the theme's text box. The font shrinks (down to the minimum)
 * until the text fits; measured in canvas pixels, so every output gets the same size.
 */
export function TextLayer({ text, style, layerName = 'slide' }: TextLayerProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);
  const { textBox } = style;

  useLayoutEffect(() => {
    const box = boxRef.current;
    const element = textRef.current;
    if (!box || !element) return;
    const fit = () => {
      const size = findFittingSize(
        (candidate) => {
          element.style.fontSize = `${candidate}px`;
          return (
            element.scrollHeight <= box.clientHeight + 1 &&
            element.scrollWidth <= box.clientWidth + 1
          );
        },
        style.text.minFontSize,
        style.text.fontSize,
      );
      element.style.fontSize = `${size}px`;
      element.dataset['fitSize'] = String(size);
    };
    fit();
    // Fonts may finish loading after the first layout.
    let active = true;
    void document.fonts?.ready.then(() => {
      if (active) fit();
    });
    return () => {
      active = false;
    };
  }, [text, style]);

  return (
    <div data-layer={layerName} style={{ position: 'absolute', inset: 0 }}>
      {style.background.kind === 'color' && (
        <div style={{ position: 'absolute', inset: 0, background: style.background.color }} />
      )}
      <div
        ref={boxRef}
        style={{
          position: 'absolute',
          left: textBox.x,
          top: textBox.y,
          width: textBox.width,
          height: textBox.height,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: JUSTIFY[style.text.verticalAlign],
          overflow: 'hidden',
        }}
      >
        <p ref={textRef} style={textCss(style.text)}>
          {text}
        </p>
      </div>
    </div>
  );
}
