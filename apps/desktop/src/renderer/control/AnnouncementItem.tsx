import { useMemo, useState } from 'react';
import {
  designFromSlide,
  designText,
  slidesItemCommand,
  type SlideDesign,
  type Command,
  type CustomSlide,
  type LiveState,
  type MediaAsset,
  type PlaylistItem,
  type SlideStyle,
} from '@churchslide/core';
import { Icon } from './Icon';
import { ItemView, useGridZoom } from './ItemView';
import { SlideCard } from './SlideCard';
import { DesignEditor } from './DesignEditor';
import type { WorkMode } from './TopBar';

type SlidesItem = Extract<PlaylistItem, { kind: 'slides' }>;

interface AnnouncementItemProps {
  item: SlidesItem;
  mode: WorkMode;
  state: LiveState;
  send: (command: Command) => void;
  media: ReadonlyMap<string, MediaAsset>;
  style: SlideStyle;
  onChange: (update: (item: SlidesItem) => SlidesItem) => void;
}

/** Announcement slides of the service (ROADMAP 6.4): text, a picture, or both. */
export function AnnouncementItem(props: AnnouncementItemProps) {
  return props.mode === 'edit' ? (
    <AnnouncementEditor {...props} />
  ) : (
    <AnnouncementLive {...props} />
  );
}

function AnnouncementLive({ item, state, send, media, style }: AnnouncementItemProps) {
  const show = slidesItemCommand(item, { media, styleFor: () => style });
  const presentation = state.presentation;
  const liveIndex =
    presentation?.source.kind === 'slides' && presentation.source.itemId === item.id
      ? presentation.index
      : null;
  const slideVisible = state.layers.slide !== null;
  const zoom = useGridZoom();
  const goLive = (index: number) => {
    if (liveIndex !== null) send({ type: 'presentation.goto', index });
    else if (show) send({ ...show, index });
  };
  return (
    <ItemView title={item.title} subtitle="Text" zoom={zoom}>
      {!show ? (
        <p className="muted">No slides yet. Switch to Edit to add text or pictures.</p>
      ) : (
        <div className="slide-grid">
          {show.slides.map((slide, index) => (
            <SlideCard
              key={index}
              number={index + 1}
              label={slide.label}
              text={slide.text}
              style={style}
              background={state.layers.background}
              {...(slide.imageId ? { imageId: slide.imageId } : {})}
              design={slide.design}
              live={liveIndex === index}
              dimmed={liveIndex === index && !slideVisible}
              onClick={() => goLive(index)}
            />
          ))}
        </div>
      )}
    </ItemView>
  );
}

function AnnouncementEditor({ item, media, style, onChange }: AnnouncementItemProps) {
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, Math.max(item.slides.length - 1, 0));
  const slide = item.slides[index];
  // Old slides (text + theme) open as objects; saved as a design on the first change.
  const fallback = useMemo(
    () => (slide ? designFromSlide(slide, style) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when that slide's content changes
    [index, slide?.text, slide?.imageId, style],
  );
  const design = slide?.design ?? fallback;

  const setSlides = (change: (slides: CustomSlide[]) => CustomSlide[]) =>
    onChange((current) => ({ ...current, slides: change([...current.slides]) }));
  const move = (from: number, delta: number) => {
    setSlides((slides) => {
      const [moved] = slides.splice(from, 1);
      if (moved) slides.splice(from + delta, 0, moved);
      return slides;
    });
    setSelected(from + delta);
  };
  const addSlide = () => {
    const fresh = designFromSlide({ text: 'New slide' }, style);
    setSlides((slides) => [...slides, { text: 'New slide', design: fresh }]);
    setSelected(item.slides.length);
  };
  const saveDesign = (next: SlideDesign) =>
    setSlides((slides) =>
      slides.map((s, i) => {
        if (i !== index) return s;
        const { imageId: _picture, ...rest } = s;
        return { ...rest, text: designText(next), design: next };
      }),
    );

  return (
    <ItemView
      title={item.title}
      heading={
        <input
          className="title-input"
          // Remount when the saved title changes, so the field follows undo/other edits.
          key={item.title}
          defaultValue={item.title}
          aria-label="Announcement title"
          onBlur={(event) => {
            const title = event.target.value.trim();
            if (title && title !== item.title) onChange((current) => ({ ...current, title }));
          }}
        />
      }
      subtitle="Text"
      tools={
        <button className="primary" onClick={addSlide}>
          <Icon name="plus" size={16} />
          Add slide
        </button>
      }
    >
      <div className="announcement-design">
        <ol className="announcement-strip" aria-label="Announcement slides">
          {item.slides.map((s, i) => (
            <li key={i} className={i === index ? 'selected' : ''}>
              <SlideCard
                number={i + 1}
                label={`Slide ${i + 1}`}
                text={s.text}
                style={style}
                {...(s.imageId && media.get(s.imageId)?.status === 'ok'
                  ? { imageId: s.imageId }
                  : {})}
                design={s.design}
                live={false}
                onClick={() => setSelected(i)}
              />
              {i === index && (
                <div className="announcement-tools">
                  <button
                    className="icon-button"
                    aria-label={`Move slide ${i + 1} up`}
                    title="Move up"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <Icon name="up" size={16} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Move slide ${i + 1} down`}
                    title="Move down"
                    disabled={i === item.slides.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <Icon name="down" size={16} />
                  </button>
                  <button
                    className="icon-button danger-text"
                    aria-label={`Remove slide ${i + 1}`}
                    title="Remove this slide"
                    onClick={() => setSlides((slides) => slides.filter((_, j) => j !== i))}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
        {design ? (
          <DesignEditor
            key={index}
            design={design}
            media={media}
            allowCountdown={false}
            values={{ countdown: '5:00', clock: '10:00' }}
            onChange={saveDesign}
          />
        ) : (
          <p className="muted">No slides yet. Press “Add slide”.</p>
        )}
      </div>
    </ItemView>
  );
}
