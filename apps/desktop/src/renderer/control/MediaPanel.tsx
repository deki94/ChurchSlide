import { useCallback, useEffect, useRef, useState } from 'react';
import type { BackgroundContent, Command, LiveState, MediaAsset } from '@churchslide/core';
import { thumbnailUrl } from '../../shared/media';
import { probeMedia } from './probe-media';

const STATUS_TEXT: Record<MediaAsset['status'], string | null> = {
  ok: null,
  pending: 'Checking…',
  missing: 'File missing',
  unsupported: 'Cannot be shown',
};

function formatDuration(ms: number | undefined): string {
  if (ms === undefined) return '';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function backgroundFor(asset: MediaAsset): BackgroundContent {
  return asset.kind === 'video'
    ? { kind: 'video', mediaId: asset.id, loop: true }
    : { kind: 'image', mediaId: asset.id };
}

interface MediaPanelProps {
  state: LiveState;
  send: (command: Command) => void;
}

/** Library → Media: add pictures/videos and put them behind the text (R-MEDIA-1/2). */
export function MediaPanel({ state, send }: MediaPanelProps) {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const probing = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    void window.churchslide.media.list().then((list) => {
      if (active) setAssets(list);
    });
    return () => {
      active = false;
    };
  }, [version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  // Check new files one after another (size, duration, preview picture).
  useEffect(() => {
    const next = assets.find(
      (asset) => asset.status === 'pending' && !probing.current.has(asset.id),
    );
    if (!next) return;
    probing.current.add(next.id);
    void probeMedia(next)
      .then((probe) => window.churchslide.media.probe(next.id, probe))
      .then(reload);
  }, [assets, reload]);

  const importFiles = async () => {
    const summary = await window.churchslide.media.import();
    const parts = [];
    if (summary.added) parts.push(`${summary.added} added`);
    if (summary.alreadyThere) parts.push(`${summary.alreadyThere} already in the library`);
    for (const failure of summary.failed) parts.push(`${failure.fileName}: ${failure.error}`);
    setMessage(parts.length ? parts.join(' · ') : null);
    reload();
  };

  const liveBackground = state.layers.background;
  const isLive = (asset: MediaAsset) =>
    liveBackground !== null && 'mediaId' in liveBackground && liveBackground.mediaId === asset.id;

  return (
    <div className="media-panel">
      <div className="library-search">
        <button className="small-button" onClick={() => void importFiles()}>
          Add pictures and videos
        </button>
      </div>
      {message && <p className="muted small">{message}</p>}
      {assets.length === 0 ? (
        <p className="muted small">No media yet.</p>
      ) : (
        <ul className="media-grid" aria-label="Media">
          {assets.map((asset) => {
            const problem = STATUS_TEXT[asset.status];
            const usable = asset.status === 'ok';
            return (
              <li key={asset.id}>
                <button
                  className={isLive(asset) ? 'media-tile live' : 'media-tile'}
                  disabled={!usable}
                  title={usable ? 'Show behind the text' : (problem ?? '')}
                  aria-label={`${asset.fileName}${problem ? ` (${problem})` : ''}`}
                  onClick={() => send({ type: 'background.set', background: backgroundFor(asset) })}
                >
                  <span className="media-thumb">
                    {asset.status === 'ok' && (
                      <img src={thumbnailUrl(asset.id)} alt="" draggable={false} />
                    )}
                    {asset.kind === 'video' && (
                      <span className="media-badge">▶ {formatDuration(asset.durationMs)}</span>
                    )}
                    {problem && <span className="media-problem">{problem}</span>}
                  </span>
                  <span className="media-name">{asset.fileName}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
