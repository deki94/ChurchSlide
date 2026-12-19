import type { CSSProperties } from 'react';
import type { BackgroundContent, LiveState } from '@churchslide/core';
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

const fill: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' };

/** Turns a media id into a URL the current window can load. */
export type MediaUrlResolver = (mediaId: string) => string;

/**
 * How video is shown:
 * - `play`: real playback (output windows).
 * - `placeholder`: static stand-in, no decoding (control-window previews, ARCHITECTURE §5).
 */
export type VideoMode = 'play' | 'placeholder';

export interface SlideViewProps {
  state: LiveState;
  resolveMediaUrl?: MediaUrlResolver;
  videoMode?: VideoMode;
}

interface BackgroundLayerProps {
  background: BackgroundContent;
  resolveMediaUrl: MediaUrlResolver | undefined;
  videoMode: VideoMode;
}

function BackgroundLayer({ background, resolveMediaUrl, videoMode }: BackgroundLayerProps) {
  switch (background.kind) {
    case 'color':
      return <div data-layer="background" style={{ ...fill, background: background.color }} />;
    case 'video':
      if (videoMode === 'placeholder' || !resolveMediaUrl) {
        return (
          <div
            data-layer="background"
            data-video-placeholder=""
            style={{ ...fill, background: 'linear-gradient(135deg, #1d2b4a, #3b2350)' }}
          />
        );
      }
      return (
        <video
          data-layer="background"
          // Re-create the element when the media changes, so playback restarts cleanly.
          key={background.mediaId}
          src={resolveMediaUrl(background.mediaId)}
          style={{ ...fill, objectFit: 'cover' }}
          autoPlay
          muted
          loop={background.loop}
          playsInline
          disablePictureInPicture
        />
      );
  }
}

/**
 * Renders live state on the fixed 1920x1080 logical canvas.
 * Pure function of its props: the same output on projector, previews and (later) web.
 */
export function SlideView({ state, resolveMediaUrl, videoMode = 'play' }: SlideViewProps) {
  const { background, slide } = state.layers;
  const { screenMode, logoMediaId } = state;
  // Black/logo hide the layers without unmounting them, so a background video keeps
  // running and comes back without a restart.
  const layersHidden = screenMode !== 'normal';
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
      <div
        data-layers=""
        style={{ ...fill, visibility: layersHidden ? 'hidden' : 'visible' }}
        aria-hidden={layersHidden}
      >
        {background && (
          <BackgroundLayer
            background={background}
            resolveMediaUrl={resolveMediaUrl}
            videoMode={videoMode}
          />
        )}
        {slide?.kind === 'text' && (
          <div data-layer="slide" style={textStyle}>
            {slide.text}
          </div>
        )}
      </div>
      {screenMode === 'logo' && logoMediaId && resolveMediaUrl && (
        <img
          data-layer="logo"
          alt=""
          src={resolveMediaUrl(logoMediaId)}
          style={{ ...fill, objectFit: 'contain', background: '#000000' }}
          draggable={false}
        />
      )}
    </div>
  );
}
