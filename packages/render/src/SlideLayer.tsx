import { useState } from 'react';
import type { SlideContent, TextSlideContent } from '@churchslide/core';
import { TextLayer } from './TextLayer';

const KEYFRAMES =
  '@keyframes cs-fade-in{from{opacity:0}to{opacity:1}}' +
  '@keyframes cs-fade-out{from{opacity:1}to{opacity:0}}';

interface Shown {
  slide: TextSlideContent | null;
  key: number;
}

/** Live state arrives as new objects on every change (IPC); compare by content. */
export function sameSlide(a: TextSlideContent | null, b: TextSlideContent | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  return (
    a.text === b.text &&
    a.imageId === b.imageId &&
    JSON.stringify(a.style) === JSON.stringify(b.style)
  );
}

function fadeMs(slide: TextSlideContent | null | undefined): number {
  const transition = slide?.style.transition;
  return transition?.kind === 'fade' ? transition.durationMs : 0;
}

/**
 * Slide layer with the theme's transition (ROADMAP 4.3): the new slide fades in while the
 * old one fades out (cross-fade); `cut` or no transition switches at once. Clearing fades out
 * with the transition of the slide being cleared.
 */
function SlidePicture({
  slide,
  resolveMediaUrl,
}: {
  slide: TextSlideContent;
  resolveMediaUrl: ((mediaId: string) => string) | undefined;
}) {
  if (!slide.imageId || !resolveMediaUrl) return null;
  return (
    <img
      data-layer="slide-image"
      alt=""
      src={resolveMediaUrl(slide.imageId)}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
      draggable={false}
    />
  );
}

export function SlideLayer({
  slide: content,
  resolveMediaUrl,
}: {
  slide: SlideContent | null;
  /** Needed for announcement slides with a picture. */
  resolveMediaUrl?: (mediaId: string) => string;
}) {
  // Videos in front are drawn by VideoLayer; for the text layer they count as "no text".
  const slide = content?.kind === 'text' ? content : null;
  const [shown, setShown] = useState<Shown>({ slide, key: 0 });
  const [leaving, setLeaving] = useState<Shown | null>(null);

  // Derived state: react to a new slide during render (no extra frame with stale content).
  if (!sameSlide(slide, shown.slide)) {
    const duration = slide ? fadeMs(slide) : fadeMs(shown.slide);
    setLeaving(duration > 0 && shown.slide ? shown : null);
    setShown({ slide, key: shown.key + 1 });
  }

  const inMs = fadeMs(shown.slide);
  const outMs = leaving ? (shown.slide ? inMs : fadeMs(leaving.slide)) : 0;

  return (
    <>
      <style>{KEYFRAMES}</style>
      {leaving?.slide && (
        <div
          key={`leaving-${leaving.key}`}
          data-layer-leaving=""
          style={{
            position: 'absolute',
            inset: 0,
            animation: `cs-fade-out ${outMs}ms linear forwards`,
          }}
          onAnimationEnd={() => setLeaving(null)}
        >
          <SlidePicture slide={leaving.slide} resolveMediaUrl={resolveMediaUrl} />
          <TextLayer
            text={leaving.slide.text}
            style={leaving.slide.style}
            layerName="slide-leaving"
          />
        </div>
      )}
      {shown.slide && (
        <div
          key={`shown-${shown.key}`}
          style={{
            position: 'absolute',
            inset: 0,
            animation: inMs > 0 && shown.key > 0 ? `cs-fade-in ${inMs}ms linear` : undefined,
          }}
        >
          <SlidePicture slide={shown.slide} resolveMediaUrl={resolveMediaUrl} />
          <TextLayer text={shown.slide.text} style={shown.slide.style} />
        </div>
      )}
    </>
  );
}
