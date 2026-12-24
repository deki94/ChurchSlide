import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  CANVAS_H,
  CANVAS_W,
  CLOCK_TOKEN,
  COUNTDOWN_TOKEN,
  SAFE_FONTS,
  clampBox,
  newImageObject,
  newTextObject,
  reorderObject,
  type DesignObject,
  type DesignText,
  type MediaAsset,
  type SlideDesign,
} from '@churchslide/core';
import { DesignLayer, type TokenValues } from '@churchslide/render';
import { mediaUrl } from '../../shared/media';
import { Icon } from './Icon';
import { isTextField } from './use-shortcuts';

type Handle = 'move' | 'nw' | 'ne' | 'sw' | 'se';
const HANDLES: readonly Exclude<Handle, 'move'>[] = ['nw', 'ne', 'sw', 'se'];

interface Drag {
  id: string;
  handle: Handle;
  startX: number;
  startY: number;
  box: { x: number; y: number; width: number; height: number };
}

/** New box after dragging `handle` by (dx, dy) canvas pixels. */
function dragBox(drag: Drag, dx: number, dy: number) {
  const { box, handle } = drag;
  if (handle === 'move') return { ...box, x: box.x + dx, y: box.y + dy };
  const left = handle === 'nw' || handle === 'sw';
  const top = handle === 'nw' || handle === 'ne';
  const width = Math.max(40, box.width + (left ? -dx : dx));
  const height = Math.max(30, box.height + (top ? -dy : dy));
  return {
    x: left ? box.x + box.width - width : box.x,
    y: top ? box.y + box.height - height : box.y,
    width,
    height,
  };
}

interface DesignEditorProps {
  design: SlideDesign;
  onChange: (design: SlideDesign) => void;
  media: ReadonlyMap<string, MediaAsset>;
  /** What {countdown} and {clock} show in the editor. */
  values: TokenValues;
  /** Settings shown with a text that has {countdown} (what kind of countdown it is). */
  countdownSettings?: ReactNode;
  /** Offer the countdown (only on countdown items; elsewhere {countdown} has no meaning). */
  allowCountdown?: boolean;
}

/**
 * Slide editor (Deki 2026-12-24, FreeShow-like): objects on the canvas that you add, drag and
 * resize; properties of the selected object on the right.
 */
export function DesignEditor({
  design,
  onChange,
  media,
  values,
  countdownSettings,
  allowCountdown = true,
}: DesignEditorProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // While dragging, the object is drawn from this draft; saved once on release.
  const [draft, setDraft] = useState<SlideDesign | null>(null);
  const shown = draft ?? design;
  const selected = shown.objects.find((o) => o.id === selectedId) ?? null;
  const pictures = [...media.values()].filter((a) => a.kind === 'image' && a.status === 'ok');

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => setScale(stage.clientWidth / CANVAS_W));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const update = (id: string, patch: (object: DesignObject) => DesignObject) =>
    onChange({ ...design, objects: design.objects.map((o) => (o.id === id ? patch(o) : o)) });
  const add = (object: DesignObject) => {
    onChange({ ...design, objects: [...design.objects, object] });
    setSelectedId(object.id);
  };
  const remove = (id: string) => {
    onChange({ ...design, objects: design.objects.filter((o) => o.id !== id) });
    setSelectedId(null);
  };

  // Delete / Backspace removes the selected object (not while typing).
  const removeRef = useRef(remove);
  useEffect(() => {
    removeRef.current = remove;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!selectedId || isTextField(event.target)) return;
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        removeRef.current(selectedId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId]);

  const startDrag = (event: ReactPointerEvent, object: DesignObject, handle: Handle) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(object.id);
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    setDrag({
      id: object.id,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      box: { x: object.x, y: object.y, width: object.width, height: object.height },
    });
  };
  const moveDrag = (event: ReactPointerEvent) => {
    if (!drag) return;
    const dx = (event.clientX - drag.startX) / scale;
    const dy = (event.clientY - drag.startY) / scale;
    const box = clampBox(dragBox(drag, Math.round(dx), Math.round(dy)));
    setDraft({
      ...design,
      objects: design.objects.map((o) => (o.id === drag.id ? { ...o, ...box } : o)),
    });
  };
  const endDrag = () => {
    if (draft) onChange(draft);
    setDraft(null);
    setDrag(null);
  };

  return (
    <div className="design-editor">
      <div className="design-toolbar" role="toolbar" aria-label="Add to the slide">
        <button onClick={() => add(newTextObject('Text'))}>
          <Icon name="text" size={16} />
          Text
        </button>
        {allowCountdown && (
          <button
            onClick={() =>
              add(newTextObject(COUNTDOWN_TOKEN, { y: 380, height: 360, fontSize: 300 }))
            }
          >
            <Icon name="clock" size={16} />
            Countdown
          </button>
        )}
        <button
          onClick={() => add(newTextObject(CLOCK_TOKEN, { y: 820, height: 160, fontSize: 96 }))}
        >
          <Icon name="clock" size={16} />
          Clock
        </button>
        <select
          aria-label="Add picture"
          value=""
          disabled={pictures.length === 0}
          onChange={(e) => e.target.value && add(newImageObject(e.target.value))}
        >
          <option value="">{pictures.length ? '+ Picture…' : 'No pictures in Media'}</option>
          {pictures.map((p) => (
            <option key={p.id} value={p.id}>
              {p.fileName}
            </option>
          ))}
        </select>
        <span className="spacer" />
        <label className="design-inline">
          Background
          <input
            type="color"
            aria-label="Background colour"
            value={design.background.color}
            onChange={(e) =>
              onChange({ ...design, background: { ...design.background, color: e.target.value } })
            }
          />
        </label>
        <select
          aria-label="Background picture"
          value={design.background.imageId ?? ''}
          onChange={(e) => {
            const { imageId: _old, ...rest } = design.background;
            onChange({
              ...design,
              background: e.target.value ? { ...rest, imageId: e.target.value } : rest,
            });
          }}
        >
          <option value="">No background picture</option>
          {pictures.map((p) => (
            <option key={p.id} value={p.id}>
              {p.fileName}
            </option>
          ))}
        </select>
      </div>

      <div className="design-main">
        <div
          ref={stageRef}
          className="design-stage"
          aria-label="Slide"
          onPointerDown={() => setSelectedId(null)}
        >
          <div
            className="design-canvas"
            style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})` }}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <DesignLayer design={shown} values={values} resolveMediaUrl={mediaUrl} />
            {shown.objects.map((object, index) => (
              <div
                key={object.id}
                className={object.id === selectedId ? 'design-box selected' : 'design-box'}
                role="button"
                aria-label={objectName(object, index)}
                aria-pressed={object.id === selectedId}
                style={{
                  left: object.x,
                  top: object.y,
                  width: object.width,
                  height: object.height,
                  borderWidth: 2 / scale,
                }}
                onPointerDown={(e) => startDrag(e, object, 'move')}
              >
                {object.id === selectedId &&
                  HANDLES.map((handle) => (
                    <span
                      key={handle}
                      className={`design-handle ${handle}`}
                      aria-label={`Resize ${handle}`}
                      style={{ width: 14 / scale, height: 14 / scale }}
                      onPointerDown={(e) => startDrag(e, object, handle)}
                    />
                  ))}
              </div>
            ))}
          </div>
        </div>
        <aside className="design-props" aria-label="Selected object">
          {selected ? (
            <ObjectProperties
              object={selected}
              pictures={pictures}
              onChange={(patch) => update(selected.id, patch)}
              onRemove={() => remove(selected.id)}
              onReorder={(delta) => onChange(reorderObject(design, selected.id, delta))}
              allowCountdown={allowCountdown}
              extra={
                selected.kind === 'text' && selected.text.includes(COUNTDOWN_TOKEN)
                  ? countdownSettings
                  : undefined
              }
            />
          ) : (
            <p className="muted small">
              Click an object to change it
              {allowCountdown ? ' (click the countdown to set until when it counts)' : ''}. Drag to
              move it, drag a corner to change its size. Add text, the clock or a picture above.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function objectName(object: DesignObject, index: number): string {
  if (object.kind === 'image') return `Picture ${index + 1}`;
  if (object.text.includes(COUNTDOWN_TOKEN)) return `Countdown text ${index + 1}`;
  if (object.text.includes(CLOCK_TOKEN)) return `Clock text ${index + 1}`;
  return `Text ${index + 1}`;
}

interface ObjectPropertiesProps {
  object: DesignObject;
  pictures: readonly MediaAsset[];
  onChange: (patch: (object: DesignObject) => DesignObject) => void;
  onRemove: () => void;
  onReorder: (delta: 1 | -1) => void;
  extra?: ReactNode;
  allowCountdown: boolean;
}

function ObjectProperties({
  object,
  pictures,
  onChange,
  onRemove,
  onReorder,
  extra,
  allowCountdown,
}: ObjectPropertiesProps) {
  const setText = (patch: Partial<DesignText>) =>
    onChange((o) => (o.kind === 'text' ? { ...o, ...patch } : o));
  const textRef = useRef<HTMLTextAreaElement>(null);
  const insert = (token: string) => {
    if (object.kind !== 'text') return;
    const area = textRef.current;
    const at = area ? area.selectionStart : object.text.length;
    const end = area ? area.selectionEnd : at;
    setText({ text: object.text.slice(0, at) + token + object.text.slice(end) });
  };

  return (
    <div className="design-props-body">
      {extra && <div className="design-extra">{extra}</div>}
      {object.kind === 'text' ? (
        <>
          <label className="design-field wide">
            Text
            <textarea
              ref={textRef}
              aria-label="Object text"
              rows={3}
              value={object.text}
              onChange={(e) => setText({ text: e.target.value })}
            />
          </label>
          <div className="design-tokens">
            {allowCountdown && (
              <button className="small-button" onClick={() => insert(COUNTDOWN_TOKEN)}>
                + Countdown
              </button>
            )}
            <button className="small-button" onClick={() => insert(CLOCK_TOKEN)}>
              + Clock
            </button>
          </div>
          <label className="design-field wide">
            Font
            <select
              aria-label="Font"
              value={object.fontFamily}
              onChange={(e) => setText({ fontFamily: e.target.value })}
            >
              {!SAFE_FONTS.includes(object.fontFamily as (typeof SAFE_FONTS)[number]) && (
                <option value={object.fontFamily}>{object.fontFamily}</option>
              )}
              {SAFE_FONTS.map((font) => (
                <option key={font} value={font}>
                  {font}
                </option>
              ))}
            </select>
          </label>
          <label className="design-field">
            Size
            <input
              type="number"
              aria-label="Font size"
              min={8}
              max={800}
              value={object.fontSize}
              onChange={(e) => {
                const size = Number(e.target.value);
                if (size >= 8 && size <= 800) setText({ fontSize: size });
              }}
            />
          </label>
          <label className="design-field">
            Colour
            <input
              type="color"
              aria-label="Text colour"
              value={object.color}
              onChange={(e) => setText({ color: e.target.value })}
            />
          </label>
          <div className="design-toggles">
            <button
              className={object.bold ? 'toggle selected' : 'toggle'}
              aria-pressed={object.bold}
              onClick={() => setText({ bold: !object.bold })}
            >
              <b>B</b>
            </button>
            <button
              className={object.italic ? 'toggle selected' : 'toggle'}
              aria-pressed={object.italic}
              onClick={() => setText({ italic: !object.italic })}
            >
              <i>I</i>
            </button>
            {(['left', 'center', 'right'] as const).map((align) => (
              <button
                key={align}
                className={object.align === align ? 'toggle selected' : 'toggle'}
                aria-pressed={object.align === align}
                aria-label={`Align ${align}`}
                onClick={() => setText({ align })}
              >
                {align === 'left' ? '⟸' : align === 'center' ? '≡' : '⟹'}
              </button>
            ))}
            <label className="design-check">
              <input
                type="checkbox"
                checked={object.shadow}
                onChange={(e) => setText({ shadow: e.target.checked })}
              />
              Shadow
            </label>
          </div>
        </>
      ) : (
        <>
          <label className="design-field wide">
            Picture
            <select
              aria-label="Picture"
              value={object.mediaId}
              onChange={(e) =>
                onChange((o) => (o.kind === 'image' ? { ...o, mediaId: e.target.value } : o))
              }
            >
              {!pictures.some((p) => p.id === object.mediaId) && (
                <option value={object.mediaId}>Missing picture</option>
              )}
              {pictures.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fileName}
                </option>
              ))}
            </select>
          </label>
          <label className="design-field wide">
            Fit
            <select
              aria-label="Fit"
              value={object.fit}
              onChange={(e) =>
                onChange((o) =>
                  o.kind === 'image'
                    ? { ...o, fit: e.target.value === 'cover' ? 'cover' : 'contain' }
                    : o,
                )
              }
            >
              <option value="contain">Whole picture</option>
              <option value="cover">Fill the box</option>
            </select>
          </label>
        </>
      )}
      <div className="design-position" aria-label="Position and size">
        {(['x', 'y', 'width', 'height'] as const).map((key) => (
          <label key={key} className="design-field">
            {key === 'x' ? 'Left' : key === 'y' ? 'Top' : key === 'width' ? 'Width' : 'Height'}
            <input
              type="number"
              aria-label={
                key === 'x' ? 'Left' : key === 'y' ? 'Top' : key === 'width' ? 'Width' : 'Height'
              }
              value={Math.round(object[key])}
              onChange={(e) => {
                const value = Number(e.target.value);
                if (Number.isFinite(value)) onChange((o) => clampBox({ ...o, [key]: value }));
              }}
            />
          </label>
        ))}
      </div>
      <div className="design-actions">
        <button className="small-button" onClick={() => onReorder(1)}>
          To front
        </button>
        <button className="small-button" onClick={() => onReorder(-1)}>
          To back
        </button>
        <span className="spacer" />
        <button className="small-button danger-text" onClick={onRemove}>
          <Icon name="trash" size={14} />
          Delete
        </button>
      </div>
    </div>
  );
}
