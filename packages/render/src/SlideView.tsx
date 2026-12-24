import type { CSSProperties } from 'react';
import type { BackgroundContent, LiveState } from '@churchslide/core';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './canvas-fit';
import { SlideLayer } from './SlideLayer';
import { DesignSlideLayer, TimerLayer } from './TimerLayer';
import { VideoLayer } from './VideoLayer';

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
  /** Thumbnail of a video, shown instead of it in `placeholder` mode. */
  resolveThumbnailUrl?: MediaUrlResolver;
  /** True only on the main output: a video in front may play its sound there (6.3). */
  allowAudio?: boolean;
  onProblem?: (message: string) => void;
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
    case 'image':
      if (!resolveMediaUrl) {
        return <div data-layer="background" style={{ ...fill, background: '#202020' }} />;
      }
      return (
        <img
          data-layer="background"
          alt=""
          src={resolveMediaUrl(background.mediaId)}
          style={{ ...fill, objectFit: 'cover' }}
          draggable={false}
        />
      );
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
export function SlideView({
  state,
  resolveMediaUrl,
  videoMode = 'play',
  resolveThumbnailUrl,
  allowAudio = false,
  onProblem,
}: SlideViewProps) {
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
        {slide?.kind === 'video' &&
          (videoMode === 'play' && resolveMediaUrl ? (
            <VideoLayer
              key={`${slide.mediaId}`}
              video={slide}
              src={resolveMediaUrl(slide.mediaId)}
              // Black/Logo also silence the video; it keeps running underneath.
              allowAudio={allowAudio && !layersHidden}
              {...(onProblem ? { onProblem } : {})}
            />
          ) : (
            <div
              data-layer="video"
              data-video-placeholder=""
              style={{ ...fill, background: '#000000' }}
            >
              {resolveThumbnailUrl && (
                <img
                  alt=""
                  src={resolveThumbnailUrl(slide.mediaId)}
                  style={{ ...fill, objectFit: 'contain' }}
                  draggable={false}
                />
              )}
            </div>
          ))}
        <SlideLayer slide={slide} {...(resolveMediaUrl ? { resolveMediaUrl } : {})} />
        {slide?.kind === 'design' && (
          <DesignSlideLayer slide={slide} resolveMediaUrl={resolveMediaUrl} />
        )}
        {slide?.kind === 'timer' && <TimerLayer slide={slide} resolveMediaUrl={resolveMediaUrl} />}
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
