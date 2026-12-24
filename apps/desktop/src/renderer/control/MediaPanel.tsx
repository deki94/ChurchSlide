import { useEffect, useRef, useState } from 'react';
import type { BackgroundContent, Command, LiveState, MediaAsset } from '@churchslide/core';
import { thumbnailUrl } from '../../shared/media';
import { Icon } from './Icon';
import { probeMedia } from './probe-media';
import type { MediaApi } from './use-media';

const STATUS_TEXT: Record<MediaAsset['status'], string | null> = {
  ok: null,
  pending: 'Checking…',
  missing: 'File missing',
  unsupported: 'Cannot be shown',
};

export function formatDuration(ms: number | undefined): string {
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
  media: MediaApi;
  /** Adds a video to the open service order; absent when none is open. */
  onAddToService?: (mediaId: string) => void;
  /** Which files to list. */
  filter?: 'all' | 'image' | 'video';
}

/** Library → Media: add pictures/videos and put them behind the text (R-MEDIA-1/2). */
export function MediaPanel({
  state,
  send,
  media,
  onAddToService,
  filter = 'all',
}: MediaPanelProps) {
  const { assets: allAssets, reload } = media;
  const assets = allAssets;
  const shown = filter === 'all' ? allAssets : allAssets.filter((asset) => asset.kind === filter);
  const [message, setMessage] = useState<string | null>(null);
  // One click picks a file, a double-click (or "Show behind text") puts it on screen.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = assets.find((asset) => asset.id === pickedId && asset.status === 'ok');
  const showBehindText = (asset: MediaAsset) =>
    send({ type: 'background.set', background: backgroundFor(asset) });
  const probing = useRef(new Set<string>());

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
      <div className="media-toolbar">
        <button className="primary" onClick={() => void importFiles()}>
          <Icon name="plus" size={16} />
          Add pictures and videos
        </button>
        <span className="spacer" />
        {picked && <button onClick={() => showBehindText(picked)}>Show behind text</button>}
      </div>
      {message && <p className="muted small">{message}</p>}
      {shown.length === 0 ? (
        <p className="muted small">{allAssets.length === 0 ? 'No media yet.' : 'Nothing here.'}</p>
      ) : (
        <ul className="media-grid" aria-label="Media">
          {shown.map((asset) => {
            const problem = STATUS_TEXT[asset.status];
            const usable = asset.status === 'ok';
            return (
              <li key={asset.id}>
                <button
                  className={[
                    'media-tile',
                    isLive(asset) ? 'live' : '',
                    asset.id === pickedId ? 'picked' : '',
                  ].join(' ')}
                  aria-pressed={asset.id === pickedId}
                  disabled={!usable}
                  title={usable ? 'Double-click to show behind the text' : (problem ?? '')}
                  aria-label={`${asset.fileName}${problem ? ` (${problem})` : ''}`}
                  onClick={() => setPickedId(asset.id)}
                  onDoubleClick={() => showBehindText(asset)}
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
                {onAddToService && asset.kind === 'video' && usable && (
                  <button
                    className="icon-button media-add"
                    aria-label={`Add ${asset.fileName} to the service`}
                    title="Add to the service (plays in front)"
                    onClick={() => onAddToService(asset.id)}
                  >
                    <Icon name="plus" size={16} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
