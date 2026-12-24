import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  applyCommand,
  initialLiveState,
  SAFE_FONTS,
  type SlideStyle,
  type TextStyle,
  type Theme,
} from '@churchslide/core';
import { FittedCanvas, SlideView } from '@churchslide/render';
import type { ThemesSnapshot, ThemeUse } from '../../shared/ipc';
import { Icon } from './Icon';
import { ItemView } from './ItemView';

const SAVE_DELAY_MS = 500;
const SAMPLE_TEXT = 'How great is our God\nSing with me\nHow great is our God';

interface ThemeEditorProps {
  themeId: string;
  snapshot: ThemesSnapshot;
  onChanged: () => void;
  onDeleted: () => void;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="theme-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function NumberInput({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  label: string;
}) {
  return (
    <input
      type="number"
      aria-label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(event) => {
        const next = Number(event.target.value);
        if (Number.isFinite(next)) onChange(Math.min(Math.max(next, min), max));
      }}
    />
  );
}

/** Theme editor with live preview and autosave (ROADMAP 4.2, R-THEME-1/2). */
export function ThemeEditor({ themeId, snapshot, onChanged, onDeleted }: ThemeEditorProps) {
  const [draft, setDraft] = useState<Theme | null>(
    () => snapshot.themes.find((theme) => theme.id === themeId) ?? null,
  );
  const [status, setStatus] = useState<string>('Saved');
  const [sample, setSample] = useState(SAMPLE_TEXT);
  const latest = useRef(draft);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async () => {
    timer.current = null;
    const theme = latest.current;
    if (!theme) return;
    const result = await window.churchslide.themes.save(theme);
    if (result.ok) {
      if (latest.current) latest.current = { ...latest.current, rev: result.theme.rev };
      setDraft(latest.current);
      setStatus('Saved');
      onChanged();
    } else {
      setStatus(result.error);
    }
  }, [onChanged]);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        void save();
      }
    },
    [save],
  );

  if (!draft) return <p className="muted">Theme not found.</p>;

  const update = (change: (theme: Theme) => Theme) => {
    if (!latest.current) return;
    latest.current = change(latest.current);
    setDraft(latest.current);
    setStatus('Saving…');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), SAVE_DELAY_MS);
  };
  const setStyle = (patch: Partial<SlideStyle>) =>
    update((theme) => ({ ...theme, style: { ...theme.style, ...patch } }));
  const setText = (patch: Partial<TextStyle>) =>
    update((theme) => ({
      ...theme,
      style: { ...theme.style, text: { ...theme.style.text, ...patch } },
    }));
  const setBox = (patch: Partial<SlideStyle['textBox']>) => {
    const box = { ...draft.style.textBox, ...patch };
    // Keep the box inside the screen.
    box.width = Math.min(box.width, 1920 - box.x);
    box.height = Math.min(box.height, 1080 - box.y);
    setStyle({ textBox: box });
  };

  const { text, textBox, background } = draft.style;
  const preview = applyCommand(initialLiveState, {
    type: 'slide.showText',
    text: sample,
    style: draft.style,
  });
  const isDefault = (use: ThemeUse) => snapshot.defaults[use] === draft.id;
  const makeDefault = async (use: ThemeUse) => {
    await window.churchslide.themes.setDefault(use, draft.id);
    onChanged();
  };
  const remove = async () => {
    const result = await window.churchslide.themes.delete(draft.id);
    if (result.ok) onDeleted();
    else setStatus(result.error);
  };

  return (
    <ItemView
      title={draft.name}
      heading={
        <input
          className="title-input"
          aria-label="Theme name"
          value={draft.name}
          onChange={(event) => update((theme) => ({ ...theme, name: event.target.value }))}
        />
      }
      actions={
        <span className="save-status" role="status">
          {status}
        </span>
      }
      tools={
        <>
          <button disabled={isDefault('song')} onClick={() => void makeDefault('song')}>
            {isDefault('song') ? 'Default for songs ✓' : 'Use for songs'}
          </button>
          <button disabled={isDefault('text')} onClick={() => void makeDefault('text')}>
            {isDefault('text') ? 'Default for text ✓' : 'Use for text'}
          </button>
          <span className="spacer" />
          <button className="icon-button danger-text delete-button" onClick={() => void remove()}>
            <Icon name="trash" size={16} />
            Delete theme
          </button>
        </>
      }
    >
      <div className="theme-editor">
        <div className="theme-preview">
          <FittedCanvas>
            <SlideView state={preview} />
          </FittedCanvas>
        </div>
        <textarea
          className="sample-text"
          aria-label="Preview text"
          rows={3}
          value={sample}
          onChange={(event) => setSample(event.target.value)}
        />

        <h2>Text</h2>
        <div className="theme-grid">
          <Field label="Font">
            <select
              value={text.fontFamily}
              onChange={(event) => setText({ fontFamily: event.target.value })}
            >
              {SAFE_FONTS.map((font) => (
                <option key={font} value={font}>
                  {font}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Weight">
            <select
              value={text.fontWeight}
              onChange={(event) => setText({ fontWeight: Number(event.target.value) })}
            >
              <option value={400}>Normal</option>
              <option value={600}>Semi-bold</option>
              <option value={700}>Bold</option>
              <option value={900}>Black</option>
            </select>
          </Field>
          <Field label="Size">
            <NumberInput
              label="Size"
              value={text.fontSize}
              min={20}
              max={300}
              onChange={(fontSize) =>
                setText({ fontSize, minFontSize: Math.min(text.minFontSize, fontSize) })
              }
            />
          </Field>
          <Field label="Smallest size">
            <NumberInput
              label="Smallest size"
              value={text.minFontSize}
              min={10}
              max={text.fontSize}
              onChange={(minFontSize) => setText({ minFontSize })}
            />
          </Field>
          <Field label="Color">
            <input
              type="color"
              aria-label="Text color"
              value={text.color}
              onChange={(event) => setText({ color: event.target.value })}
            />
          </Field>
          <Field label="Line spacing">
            <NumberInput
              label="Line spacing"
              value={text.lineHeight}
              min={0.8}
              max={2.5}
              step={0.05}
              onChange={(lineHeight) => setText({ lineHeight })}
            />
          </Field>
          <Field label="Align">
            <select
              value={text.align}
              onChange={(event) => setText({ align: event.target.value as TextStyle['align'] })}
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </Field>
          <Field label="Position">
            <select
              value={text.verticalAlign}
              onChange={(event) =>
                setText({ verticalAlign: event.target.value as TextStyle['verticalAlign'] })
              }
            >
              <option value="top">Top</option>
              <option value="middle">Middle</option>
              <option value="bottom">Bottom</option>
            </select>
          </Field>
          <Field label="Style">
            <span className="checks">
              <label>
                <input
                  type="checkbox"
                  checked={text.italic}
                  onChange={(event) => setText({ italic: event.target.checked })}
                />{' '}
                Italic
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={text.uppercase}
                  onChange={(event) => setText({ uppercase: event.target.checked })}
                />{' '}
                Capitals
              </label>
            </span>
          </Field>
        </div>

        <h2>Outline and shadow</h2>
        <div className="theme-grid">
          <Field label="Outline">
            <NumberInput
              label="Outline"
              value={text.outline.width}
              min={0}
              max={20}
              onChange={(width) => setText({ outline: { ...text.outline, width } })}
            />
          </Field>
          <Field label="Outline color">
            <input
              type="color"
              aria-label="Outline color"
              value={text.outline.color}
              onChange={(event) =>
                setText({ outline: { ...text.outline, color: event.target.value } })
              }
            />
          </Field>
          <Field label="Shadow strength">
            <NumberInput
              label="Shadow strength"
              value={Math.round(text.shadow.opacity * 100)}
              min={0}
              max={100}
              step={5}
              onChange={(value) => setText({ shadow: { ...text.shadow, opacity: value / 100 } })}
            />
          </Field>
          <Field label="Shadow blur">
            <NumberInput
              label="Shadow blur"
              value={text.shadow.blur}
              min={0}
              max={60}
              onChange={(blur) => setText({ shadow: { ...text.shadow, blur } })}
            />
          </Field>
        </div>

        <h2>Text box and background</h2>
        <div className="theme-grid">
          <Field label="Left">
            <NumberInput
              label="Left"
              value={textBox.x}
              min={0}
              max={1820}
              onChange={(x) => setBox({ x })}
            />
          </Field>
          <Field label="Top">
            <NumberInput
              label="Top"
              value={textBox.y}
              min={0}
              max={1020}
              onChange={(y) => setBox({ y })}
            />
          </Field>
          <Field label="Width">
            <NumberInput
              label="Width"
              value={textBox.width}
              min={100}
              max={1920 - textBox.x}
              onChange={(width) => setBox({ width })}
            />
          </Field>
          <Field label="Height">
            <NumberInput
              label="Height"
              value={textBox.height}
              min={60}
              max={1080 - textBox.y}
              onChange={(height) => setBox({ height })}
            />
          </Field>
          <Field label="Background">
            <select
              value={background.kind}
              onChange={(event) =>
                setStyle({
                  background:
                    event.target.value === 'color'
                      ? { kind: 'color', color: '#101820' }
                      : { kind: 'none' },
                })
              }
            >
              <option value="none">None (show video/image behind)</option>
              <option value="color">Color</option>
            </select>
          </Field>
          {background.kind === 'color' && (
            <Field label="Background color">
              <input
                type="color"
                aria-label="Background color"
                value={background.color}
                onChange={(event) =>
                  setStyle({ background: { kind: 'color', color: event.target.value } })
                }
              />
            </Field>
          )}
          <Field label="Transition">
            <select
              value={draft.transition.kind}
              onChange={(event) =>
                update((theme) => ({
                  ...theme,
                  transition: {
                    ...theme.transition,
                    kind: event.target.value === 'cut' ? 'cut' : 'fade',
                  },
                }))
              }
            >
              <option value="fade">Fade</option>
              <option value="cut">Cut</option>
            </select>
          </Field>
          {draft.transition.kind === 'fade' && (
            <Field label="Fade (ms)">
              <NumberInput
                label="Fade duration"
                value={draft.transition.durationMs}
                min={0}
                max={3000}
                step={50}
                onChange={(durationMs) =>
                  update((theme) => ({ ...theme, transition: { ...theme.transition, durationMs } }))
                }
              />
            </Field>
          )}
        </div>
      </div>
    </ItemView>
  );
}
