import type { MediaAsset, MediaProbe } from '@churchslide/core';
import { mediaUrl } from '../../shared/media';

const TIMEOUT_MS = 15_000;
const THUMB_WIDTH = 320;

/** Loads a picture or video like an output would, to learn its size and make a preview. */
export function probeMedia(asset: MediaAsset): Promise<MediaProbe> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (probe: MediaProbe) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(probe);
    };
    const timer = setTimeout(
      () => finish({ ok: false, error: 'Took too long to load' }),
      TIMEOUT_MS,
    );

    if (asset.kind === 'image') {
      const image = new Image();
      image.onload = () =>
        finish({ ok: true, width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => finish({ ok: false, error: 'The picture cannot be opened' });
      image.src = mediaUrl(asset.id);
      return;
    }

    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.preload = 'auto';
    video.onerror = () => finish({ ok: false, error: 'The video cannot be played' });
    video.onloadedmetadata = () => {
      if (!video.videoWidth) {
        finish({ ok: false, error: 'The video has no picture' });
        return;
      }
      video.currentTime = Math.min(1, video.duration / 10 || 0);
    };
    video.onseeked = () => {
      const durationMs = Number.isFinite(video.duration)
        ? Math.round(video.duration * 1000)
        : undefined;
      let thumbnail: string | undefined;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = THUMB_WIDTH;
        canvas.height = Math.round((THUMB_WIDTH * video.videoHeight) / video.videoWidth);
        canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
        thumbnail = canvas.toDataURL('image/jpeg', 0.7);
      } catch {
        thumbnail = undefined; // A preview is nice to have; the video itself works.
      }
      finish({
        ok: true,
        width: video.videoWidth,
        height: video.videoHeight,
        ...(durationMs !== undefined ? { durationMs } : {}),
        ...(thumbnail?.startsWith('data:image/jpeg') ? { thumbnail } : {}),
      });
      video.removeAttribute('src');
      video.load();
    };
    video.src = mediaUrl(asset.id);
  });
}
