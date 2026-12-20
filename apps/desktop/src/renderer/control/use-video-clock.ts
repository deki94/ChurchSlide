import { useEffect, useState } from 'react';
import type { VideoSlideContent } from '@churchslide/core';

export interface VideoClock {
  positionMs: number;
  durationMs: number | null;
  /** True once a video that does not repeat has played to its end. */
  ended: boolean;
}

interface Anchor {
  sync: number;
  positionMs: number;
  at: number;
}

/** Where the live video is now, estimated from the last play/pause/seek (no decoding here). */
export function estimatePosition(
  video: Pick<VideoSlideContent, 'loop' | 'playback'>,
  anchor: Pick<Anchor, 'positionMs' | 'at'>,
  now: number,
  durationMs: number | null,
): VideoClock {
  const raw = video.playback.playing ? anchor.positionMs + (now - anchor.at) : anchor.positionMs;
  if (!durationMs || durationMs <= 0) return { positionMs: raw, durationMs: null, ended: false };
  if (video.loop) return { positionMs: raw % durationMs, durationMs, ended: false };
  return {
    positionMs: Math.min(raw, durationMs),
    durationMs,
    ended: video.playback.playing && raw >= durationMs,
  };
}

/** Ticks a few times a second while a video is live. */
export function useVideoClock(
  video: VideoSlideContent | null,
  durationMs: number | null,
): VideoClock | null {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [now, setNow] = useState(() => performance.now());

  // New anchor whenever the operator played, paused or seeked (derived during render).
  if (video && anchor?.sync !== video.playback.sync) {
    const at = performance.now();
    setAnchor({ sync: video.playback.sync, positionMs: video.playback.positionMs, at });
    setNow(at);
  }

  const playing = video?.playback.playing ?? false;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setNow(performance.now()), 250);
    return () => clearInterval(timer);
  }, [playing]);

  if (!video || !anchor || anchor.sync !== video.playback.sync) return null;
  return estimatePosition(video, anchor, now, durationMs);
}
