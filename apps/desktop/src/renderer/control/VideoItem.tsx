import type { Command, LiveState, MediaAsset, PlaylistItem } from '@churchslide/core';
import { mediaTitle, videoItemCommand } from '@churchslide/core';
import { thumbnailUrl } from '../../shared/media';
import { ItemView } from './ItemView';
import { formatDuration } from './MediaPanel';
import type { VideoClock } from './use-video-clock';

type MediaItem = Extract<PlaylistItem, { kind: 'media' }>;

interface VideoItemProps {
  item: MediaItem;
  asset: MediaAsset | undefined;
  state: LiveState;
  clock: VideoClock | null;
  send: (command: Command) => void;
  onChange: (update: (item: MediaItem) => MediaItem) => void;
}

/** A video of the service order (ROADMAP 6.3): start it, pause, jump, and its options. */
export function VideoItem({ item, asset, state, clock, send, onChange }: VideoItemProps) {
  if (!asset) {
    return (
      <div className="video-item">
        <p className="error">This video is no longer in the library.</p>
      </div>
    );
  }
  const start = videoItemCommand(item, asset);
  const slide = state.layers.slide;
  const live =
    state.presentation?.source.kind === 'video' &&
    state.presentation.source.itemId === item.id &&
    slide?.kind === 'video';
  const playing = live && slide.playback.playing;
  const positionMs = live && clock ? clock.positionMs : 0;
  const durationMs = asset.durationMs ?? clock?.durationMs ?? 0;

  const playback = (next: { playing: boolean; positionMs: number }) =>
    send({
      type: 'video.playback',
      playing: next.playing,
      positionMs: Math.round(next.positionMs),
    });

  return (
    <ItemView
      title={mediaTitle(asset.fileName)}
      subtitle={`Video · ${formatDuration(asset.durationMs)}`}
    >
      <div className="video-item">
        {asset.status !== 'ok' && (
          <p className="error">This video cannot be played ({asset.status}).</p>
        )}
        <button
          className={live ? 'video-poster live' : 'video-poster'}
          disabled={!start}
          aria-label="Play from the start"
          title="Play from the start"
          onClick={() => start && send(start)}
        >
          {asset.status === 'ok' && <img src={thumbnailUrl(asset.id)} alt="" draggable={false} />}
          <span className="video-poster-label">{live ? 'Live' : '▶ Play from the start'}</span>
        </button>
        <div className="video-transport" aria-label="Video controls">
          <button
            className="transport-button"
            disabled={!live}
            onClick={() => playback({ playing: !playing, positionMs })}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <input
            type="range"
            aria-label="Position"
            min={0}
            max={Math.max(durationMs, 1)}
            step={100}
            value={Math.min(positionMs, durationMs)}
            disabled={!live || durationMs === 0}
            onChange={(event) =>
              playback({ playing: Boolean(playing), positionMs: Number(event.target.value) })
            }
          />
          <span className="video-time" aria-label="Time">
            {formatDuration(positionMs)} / {formatDuration(durationMs)}
          </span>
        </div>
        <fieldset className="video-options">
          <label>
            <input
              type="checkbox"
              checked={item.audio}
              onChange={(e) => onChange((i) => ({ ...i, audio: e.target.checked }))}
            />
            Sound (from the projector output)
          </label>
          <label>
            <input
              type="checkbox"
              checked={item.loop}
              onChange={(e) => onChange((i) => ({ ...i, loop: e.target.checked }))}
            />
            Repeat
          </label>
          <label>
            <input
              type="checkbox"
              checked={item.autoAdvance}
              disabled={item.loop}
              onChange={(e) => onChange((i) => ({ ...i, autoAdvance: e.target.checked }))}
            />
            Go to the next item when it ends
          </label>
          <p className="muted small">Changes apply the next time the video starts.</p>
        </fieldset>
      </div>
    </ItemView>
  );
}
