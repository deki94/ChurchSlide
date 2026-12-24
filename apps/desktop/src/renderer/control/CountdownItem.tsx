import {
  countdownItemCommand,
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

type CountdownItemData = Extract<PlaylistItem, { kind: 'countdown' }>;

interface CountdownItemProps {
  item: CountdownItemData;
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

/** Countdown or clock in the service order (ROADMAP 7.1/7.2): settings and Start. */
export function CountdownItem({ item, state, style, send, onChange }: CountdownItemProps) {
  const start = countdownItemCommand(item, { styleFor: () => style });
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
          <label className="countdown-field">
            Text above
            <input
              type="text"
              aria-label="Text above"
              placeholder="e.g. Service starts in"
              maxLength={100}
              value={item.label ?? ''}
              onChange={(e) => {
                const label = e.target.value;
                onChange(({ label: _old, ...rest }) => (label ? { ...rest, label } : rest));
              }}
            />
          </label>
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
            Changes apply when you start it again.
          </p>
        </fieldset>
      </div>
    </ItemView>
  );
}
