import { useState } from 'react';
import {
  applyCommand,
  countdownItemCommand,
  DEFAULT_TIME_SIZE,
  initialLiveState,
  SAFE_FONTS,
  type MediaAsset,
  countdownTitle,
  formatCountdown,
  type Command,
  type LiveState,
  type PlaylistItem,
  type SlideStyle,
} from '@churchslide/core';
import { FittedCanvas, SlideView } from '@churchslide/render';
import { mediaUrl } from '../../shared/media';
import { ItemView } from './ItemView';
import type { WorkMode } from './TopBar';

type CountdownItemData = Extract<PlaylistItem, { kind: 'countdown' }>;

interface CountdownItemProps {
  item: CountdownItemData;
  mode: WorkMode;
  media: ReadonlyMap<string, MediaAsset>;
  state: LiveState;
  style: SlideStyle;
  send: (command: Command) => void;
  onChange: (update: (item: CountdownItemData) => CountdownItemData) => void;
}

const MODES: readonly { mode: CountdownItemData['mode']; label: string }[] = [
  { mode: 'untilTime', label: 'Until a time' },
  { mode: 'duration', label: 'For minutes' },
  { mode: 'clock', label: 'Clock' },
];

/** Target text shown on the start button. */
function targetText(item: CountdownItemData): string {
  if (item.mode === 'clock') return 'Clock';
  if (item.mode === 'untilTime') return `until ${item.target}`;
  return formatCountdown(Number(item.target) || 0);
}

/** Countdown or clock in the service order (ROADMAP 7.1/7.2): Show = timing and Start, Edit = look. */
export function CountdownItem(props: CountdownItemProps) {
  return props.mode === 'edit' ? <CountdownEditor {...props} /> : <CountdownShow {...props} />;
}

/** Sets or removes an optional field (empty = use the theme). */
function setOptional(
  item: CountdownItemData,
  key: 'label' | 'textBelow' | 'imageId' | 'fontFamily' | 'color',
  value: string,
): CountdownItemData {
  const next: CountdownItemData = { ...item, [key]: value || undefined };
  // Leave unset fields out (stored JSON stays clean, schema fields are optional).
  return Object.fromEntries(
    Object.entries(next).filter(([, v]) => v !== undefined),
  ) as CountdownItemData;
}

function CountdownEditor({ item, media, style, onChange }: CountdownItemProps) {
  const [previewNow] = useState(() => Date.now());
  const preview = countdownItemCommand(item, {
    styleFor: () => style,
    media,
    now: () => previewNow,
  });
  const previewState = preview ? applyCommand(initialLiveState, preview) : initialLiveState;
  const pictures = [...media.values()].filter(
    (asset) => asset.kind === 'image' && asset.status === 'ok',
  );
  const set = (key: Parameters<typeof setOptional>[1], value: string) =>
    onChange((current) => setOptional(current, key, value));

  return (
    <ItemView title={countdownTitle(item)} subtitle="Edit countdown">
      <div className="countdown-editor">
        <section className="editor-card">
          <h2>Text</h2>
          <label className="countdown-field">
            Text above
            <input
              type="text"
              aria-label="Text above"
              placeholder="e.g. Service starts in"
              maxLength={100}
              value={item.label ?? ''}
              onChange={(e) => set('label', e.target.value)}
            />
          </label>
          <label className="countdown-field">
            Text below
            <textarea
              aria-label="Text below"
              placeholder="e.g. Welcome! Please take a seat."
              maxLength={500}
              rows={3}
              value={item.textBelow ?? ''}
              onChange={(e) => set('textBelow', e.target.value)}
            />
          </label>
        </section>
        <section className="editor-card">
          <h2>Look</h2>
          <label className="countdown-field">
            Font
            <select
              aria-label="Font"
              value={item.fontFamily ?? ''}
              onChange={(e) => set('fontFamily', e.target.value)}
            >
              <option value="">From the theme ({style.text.fontFamily})</option>
              {SAFE_FONTS.map((font) => (
                <option key={font} value={font}>
                  {font}
                </option>
              ))}
            </select>
          </label>
          <div className="countdown-field">
            Text colour
            <span className="countdown-color">
              <input
                type="color"
                aria-label="Text colour"
                value={item.color ?? style.text.color}
                onChange={(e) => set('color', e.target.value)}
              />
              {item.color && (
                <button className="link-button" onClick={() => set('color', '')}>
                  Use the theme colour
                </button>
              )}
            </span>
          </div>
          <label className="countdown-field">
            Size of the time
            <input
              type="range"
              aria-label="Size of the time"
              min={120}
              max={500}
              step={10}
              value={item.timeSize ?? DEFAULT_TIME_SIZE}
              onChange={(e) =>
                onChange((current) => ({ ...current, timeSize: Number(e.target.value) }))
              }
            />
          </label>
          <label className="countdown-field">
            Picture behind
            <select
              aria-label="Picture behind"
              value={item.imageId ?? ''}
              onChange={(e) => set('imageId', e.target.value)}
            >
              <option value="">No picture</option>
              {item.imageId && !pictures.some((p) => p.id === item.imageId) && (
                <option value={item.imageId}>Missing picture</option>
              )}
              {pictures.map((picture) => (
                <option key={picture.id} value={picture.id}>
                  {picture.fileName}
                </option>
              ))}
            </select>
          </label>
          {pictures.length === 0 && (
            <p className="muted small">Add pictures in Library → Media to use one here.</p>
          )}
          <p className="muted small">
            Other things (outline, shadow) come from the theme of this item. Changes apply when you
            start it again.
          </p>
        </section>
        <div className="editor-preview countdown-preview" aria-label="Preview">
          <FittedCanvas>
            <SlideView state={previewState} resolveMediaUrl={mediaUrl} videoMode="placeholder" />
          </FittedCanvas>
        </div>
      </div>
    </ItemView>
  );
}

function CountdownShow({ item, state, style, media, send, onChange }: CountdownItemProps) {
  const start = countdownItemCommand(item, { styleFor: () => style, media });
  const live =
    state.presentation?.source.kind === 'timer' &&
    state.presentation.source.itemId === item.id &&
    state.layers.slide?.kind === 'timer';
  const minutes = item.mode === 'duration' ? Math.round(Number(item.target) / 60) : 5;

  const setMode = (mode: CountdownItemData['mode']) =>
    onChange((current) => ({
      ...current,
      mode,
      target: mode === 'untilTime' ? '10:00' : mode === 'duration' ? '300' : '',
    }));

  return (
    <ItemView title={countdownTitle(item)} subtitle={item.mode === 'clock' ? 'Clock' : 'Countdown'}>
      <div className="video-item countdown-item">
        <button
          className={live ? 'video-poster countdown-poster live' : 'video-poster countdown-poster'}
          disabled={!start}
          aria-label={live ? 'Start again' : 'Start'}
          title={live ? 'Start again' : 'Show on the screens'}
          onClick={() => start && send(start)}
        >
          {live ? (
            <FittedCanvas>
              <SlideView state={state} resolveMediaUrl={mediaUrl} videoMode="placeholder" />
            </FittedCanvas>
          ) : (
            <span className="countdown-target">{start ? targetText(item) : 'Check the time'}</span>
          )}
          <span className="video-poster-label">{live ? 'Live' : '▶ Start'}</span>
        </button>
        <fieldset className="video-options">
          <div className="segmented" role="radiogroup" aria-label="Kind">
            {MODES.map((option) => (
              <button
                key={option.mode}
                role="radio"
                aria-checked={item.mode === option.mode}
                className={item.mode === option.mode ? 'selected' : ''}
                onClick={() => item.mode !== option.mode && setMode(option.mode)}
              >
                {option.label}
              </button>
            ))}
          </div>
          {item.mode === 'untilTime' && (
            <label className="countdown-field">
              Ends at
              <input
                type="time"
                aria-label="Ends at"
                value={item.target}
                onChange={(e) =>
                  e.target.value && onChange((i) => ({ ...i, target: e.target.value }))
                }
              />
            </label>
          )}
          {item.mode === 'duration' && (
            <label className="countdown-field">
              Minutes
              <input
                type="number"
                aria-label="Minutes"
                min={1}
                max={600}
                value={minutes}
                onChange={(e) => {
                  const value = Math.round(Number(e.target.value));
                  if (value >= 1 && value <= 600) {
                    onChange((i) => ({ ...i, target: String(value * 60) }));
                  }
                }}
              />
            </label>
          )}
          {item.mode !== 'clock' && (
            <label>
              <input
                type="checkbox"
                checked={item.onEnd === 'next'}
                onChange={(e) =>
                  onChange((i) => ({ ...i, onEnd: e.target.checked ? 'next' : 'hold' }))
                }
              />
              Go to the next item at 0:00
            </label>
          )}
          <p className="muted small">
            {item.mode === 'clock'
              ? 'Shows the time of day.'
              : item.onEnd === 'next'
                ? 'At 0:00 the next item of the service goes live.'
                : 'At 0:00 the screens stay at 0:00.'}{' '}
            Text, font and picture: Edit. Changes apply when you start it again.
          </p>
        </fieldset>
      </div>
    </ItemView>
  );
}
