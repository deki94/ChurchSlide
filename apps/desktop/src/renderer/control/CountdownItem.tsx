import { useMemo, useState } from 'react';
import {
  countdownItemCommand,
  countdownTimer,
  defaultCountdownDesign,
  type MediaAsset,
  type TimerContent,
  countdownTitle,
  formatCountdown,
  type Command,
  type LiveState,
  type PlaylistItem,
  type SlideStyle,
} from '@churchslide/core';
import { FittedCanvas, SlideView, timerValues, useTimerNow } from '@churchslide/render';
import { DesignEditor } from './DesignEditor';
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

function CountdownEditor({ item, media, onChange }: CountdownItemProps) {
  const [previewNow] = useState(() => Date.now());
  const timer = useMemo<TimerContent>(
    () => countdownTimer(item, previewNow) ?? { kind: 'clock' },
    [item, previewNow],
  );
  const now = useTimerNow(timer);
  // Made once, so its objects keep their ids (and stay selected) until it is saved.
  const [fallback] = useState(() =>
    defaultCountdownDesign({ label: item.label, clock: item.mode === 'clock' }),
  );
  const design = item.design ?? fallback;
  const change: CountdownItemProps['onChange'] = (update) =>
    onChange((current) => ({ ...update(current), design: update(current).design ?? design }));

  return (
    <ItemView
      title={countdownTitle(item)}
      heading={
        <input
          className="title-input"
          key={item.label ?? ''}
          defaultValue={item.label ?? ''}
          placeholder={countdownTitle({ ...item, label: '' })}
          aria-label="Countdown name"
          onBlur={(event) => {
            const label = event.target.value.trim();
            if (label !== (item.label ?? '')) {
              onChange(({ label: _old, ...rest }) => (label ? { ...rest, label } : rest));
            }
          }}
        />
      }
      subtitle="Edit countdown"
    >
      <DesignEditor
        countdownSettings={<CountdownTiming item={item} onChange={change} compact />}
        design={design}
        media={media}
        values={timerValues(timer, now)}
        onChange={(next) => onChange((current) => ({ ...current, design: next }))}
      />
    </ItemView>
  );
}

function CountdownShow({ item, state, style, media, send, onChange }: CountdownItemProps) {
  const start = countdownItemCommand(item, { styleFor: () => style, media });
  const live =
    state.presentation?.source.kind === 'timer' &&
    state.presentation.source.itemId === item.id &&
    state.layers.slide?.kind === 'timer';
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
        <CountdownTiming item={item} onChange={onChange} />
      </div>
    </ItemView>
  );
}

/** What kind of countdown it is: until a time, for minutes, or the clock; and what happens at 0:00. */
function CountdownTiming({
  item,
  onChange,
  compact = false,
}: Pick<CountdownItemProps, 'item' | 'onChange'> & { compact?: boolean }) {
  const minutes = item.mode === 'duration' ? Math.round(Number(item.target) / 60) : 5;
  const setMode = (mode: CountdownItemData['mode']) =>
    onChange((current) => ({
      ...current,
      mode,
      target: mode === 'untilTime' ? '10:00' : mode === 'duration' ? '300' : '',
    }));
  return (
    <fieldset
      className={
        compact ? 'video-options countdown-timing compact' : 'video-options countdown-timing'
      }
    >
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
            onChange={(e) => e.target.value && onChange((i) => ({ ...i, target: e.target.value }))}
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
            onChange={(e) => onChange((i) => ({ ...i, onEnd: e.target.checked ? 'next' : 'hold' }))}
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
        {compact
          ? 'Changes apply when you start it again.'
          : 'Texts, pictures and their size and place: Edit. Changes apply when you start it again.'}
      </p>
    </fieldset>
  );
}
