import { useEffect, useMemo, useRef } from 'react';
import {
  initialLiveState,
  type BackgroundContent,
  type LiveState,
  type SectionKind,
  type SlideDesign,
  type SlideStyle,
} from '@churchslide/core';
import { FittedCanvas, SlideView } from '@churchslide/render';
import { mediaUrl } from '../../shared/media';

interface SlideCardProps {
  label: string;
  /** Slide number shown in the corner of the label (1-based). */
  number?: number;
  /** Smaller text after the label, e.g. "1/2" for the first slide of a long verse. */
  detail?: string;
  text: string;
  live?: boolean;
  /** Live slide whose text was cleared from the screen. */
  dimmed?: boolean;
  warning?: string | null;
  /** Look of the slide: when given, the card shows the slide as the output draws it. */
  style?: SlideStyle;
  /** Picture of an announcement slide. */
  imageId?: string;
  /** Slide made in the slide editor: the card shows it instead of text + theme. */
  design?: SlideDesign | undefined;
  /** What is behind the text on the outputs right now (pictures and colors are drawn). */
  background?: BackgroundContent | null;
  /** Song part, gives the label its color. */
  part?: SectionKind;
  onClick?: () => void;
}

/** One slide in a grid: a small picture of the slide as it will look, with its label below. */
export function SlideCard({
  label,
  number,
  detail,
  text,
  live = false,
  dimmed = false,
  warning = null,
  style,
  imageId,
  design,
  background = null,
  part,
  onClick,
}: SlideCardProps) {
  const ref = useRef<HTMLButtonElement>(null);
  // Keep the live slide visible when moving with the keyboard.
  useEffect(() => {
    if (live) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [live]);

  const thumbnail = useMemo<LiveState | null>(() => {
    if (design) {
      return {
        ...initialLiveState,
        layers: { background: null, slide: { kind: 'design', design } },
      };
    }
    if (!style) return null;
    // Thumbnails never fade: drop the transition.
    const { transition: _transition, ...still } = style;
    return {
      ...initialLiveState,
      layers: {
        background: background?.kind === 'video' ? null : background,
        slide: { kind: 'text', text, style: still, ...(imageId ? { imageId } : {}) },
      },
    };
  }, [style, text, imageId, background, design]);

  const className = [
    'slide-card',
    live ? 'live' : '',
    dimmed ? 'dimmed' : '',
    onClick ? 'clickable' : '',
  ].join(' ');
  const content = (
    <>
      <span className="slide-thumb">
        {thumbnail ? (
          <FittedCanvas>
            <SlideView state={thumbnail} resolveMediaUrl={mediaUrl} videoMode="placeholder" />
          </FittedCanvas>
        ) : (
          <span className="slide-card-text">{text}</span>
        )}
        {warning && <span className="slide-card-warning">{warning}</span>}
      </span>
      <span className={`slide-card-label part-${part ?? 'none'}`}>
        <span className="slide-number">{number ?? ''}</span>
        <span className="slide-name">
          {label}
          {detail && <span className="slide-detail"> {detail}</span>}
        </span>
        <span className="slide-state">
          {live && <span className="live-tag">{dimmed ? 'CLEARED' : 'LIVE'}</span>}
        </span>
      </span>
    </>
  );
  return onClick ? (
    <button ref={ref} className={className} onClick={onClick} aria-pressed={live}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}
