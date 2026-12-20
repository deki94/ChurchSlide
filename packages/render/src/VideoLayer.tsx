import { useEffect, useRef, type CSSProperties } from 'react';
import type { VideoSlideContent } from '@churchslide/core';

const fill: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' };

/** Seeks only when an output is noticeably off, so a pause does not make a visible jump. */
const RESYNC_TOLERANCE_S = 0.3;

export interface VideoLayerProps {
  video: VideoSlideContent;
  src: string;
  /** Only the main output plays sound (6.3); every other view is muted. */
  allowAudio: boolean;
  /** Reports playback problems (e.g. autoplay refused) without throwing into the view. */
  onProblem?: (message: string) => void;
}

/**
 * A video in front of the background (playlist media item). Every output plays its own copy;
 * whenever the operator plays, pauses or seeks (`playback.sync` changes) each output jumps to
 * the same position, so outputs stay together.
 */
export function VideoLayer({ video, src, allowAudio, onProblem }: VideoLayerProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const { playing, positionMs, sync } = video.playback;
  const muted = !(allowAudio && video.audio);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const target = positionMs / 1000;
    if (Math.abs(element.currentTime - target) > RESYNC_TOLERANCE_S) element.currentTime = target;
    if (playing) {
      element.play().catch((error: unknown) => {
        // Sound may be blocked by the browser's autoplay rules: play muted rather than not at all.
        if (!element.muted) {
          element.muted = true;
          void element.play().catch(() => undefined);
        }
        onProblem?.(`Video could not start normally: ${String(error)}`);
      });
    } else {
      element.pause();
    }
    // Re-sync only when the operator acted (sync), not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync]);

  return (
    <video
      ref={ref}
      data-layer="video"
      data-playing={playing ? '' : undefined}
      // A new element per media file, so a different video starts cleanly.
      key={video.mediaId}
      src={src}
      style={{ ...fill, objectFit: 'contain', background: '#000000' }}
      muted={muted}
      loop={video.loop}
      playsInline
      disablePictureInPicture
      preload="auto"
    />
  );
}
