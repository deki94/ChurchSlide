import { useEffect, useState } from 'react';
import type { OutputFrameStats } from '../../shared/ipc';
import { outputId } from '../page-params';

const REPORT_INTERVAL_MS = 1000;

function readVideoStats(): Omit<OutputFrameStats, 'fps'> {
  const video = document.querySelector<HTMLVideoElement>('video[data-layer="background"]');
  if (!video) return { videoFramesTotal: 0, videoFramesDropped: 0, videoState: 'none' };
  const quality = video.getVideoPlaybackQuality();
  return {
    videoFramesTotal: quality.totalVideoFrames,
    videoFramesDropped: quality.droppedVideoFrames,
    videoState: video.error ? 'error' : video.paused ? 'paused' : 'playing',
  };
}

/**
 * Benchmark-only overlay: measures rendered frames per second and video frame
 * drops, shows them in the corner and reports them to the main process.
 */
export function BenchmarkOverlay() {
  const [stats, setStats] = useState<OutputFrameStats | null>(null);

  useEffect(() => {
    let frames = 0;
    let windowStart = performance.now();
    let rafId = 0;
    const onFrame = (now: number) => {
      frames++;
      const elapsed = now - windowStart;
      if (elapsed >= REPORT_INTERVAL_MS) {
        const next: OutputFrameStats = { fps: (frames * 1000) / elapsed, ...readVideoStats() };
        frames = 0;
        windowStart = now;
        setStats(next);
        window.churchslide.benchmark.reportStats(next);
      }
      rafId = requestAnimationFrame(onFrame);
    };
    rafId = requestAnimationFrame(onFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      style={{
        position: 'fixed',
        top: 8,
        left: 8,
        padding: '4px 8px',
        font: '600 14px/1.3 Consolas, monospace',
        color: '#0f0',
        background: 'rgba(0, 0, 0, 0.7)',
        borderRadius: 4,
        pointerEvents: 'none',
      }}
    >
      {outputId} ·{' '}
      {stats
        ? `${stats.fps.toFixed(1)} fps · video ${stats.videoState} · dropped ${stats.videoFramesDropped}/${stats.videoFramesTotal}`
        : 'measuring…'}
    </div>
  );
}
