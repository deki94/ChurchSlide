import {
  slidesItemCommand,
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
  const pictures = [...media.values()].filter(
    (asset) => asset.kind === 'image' && asset.status === 'ok',
  );
  const setSlides = (change: (slides: CustomSlide[]) => CustomSlide[]) =>
    onChange((current) => ({ ...current, slides: change([...current.slides]) }));
  const updateSlide = (index: number, patch: (slide: CustomSlide) => CustomSlide) =>
    setSlides((slides) => slides.map((slide, i) => (i === index ? patch(slide) : slide)));
  const move = (index: number, delta: number) =>
    setSlides((slides) => {
      const [moved] = slides.splice(index, 1);
      if (moved) slides.splice(index + delta, 0, moved);
      return slides;
    });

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
        <button
          className="primary"
          onClick={() => setSlides((slides) => [...slides, { text: '' }])}
        >
          <Icon name="plus" size={16} />
          Add slide
        </button>
      }
    >
      <div className="announcement">
        <ol className="announcement-slides" aria-label="Announcement slides">
          {item.slides.map((slide, index) => (
            <li
              key={`${index}-${slide.text}-${slide.imageId ?? ''}`}
              className="announcement-slide"
            >
              <SlideCard
                number={index + 1}
                label={`Slide ${index + 1}`}
                text={slide.text}
                style={style}
                {...(slide.imageId && media.get(slide.imageId)?.status === 'ok'
                  ? { imageId: slide.imageId }
                  : {})}
              />
              <div>
                <textarea
                  aria-label={`Text of slide ${index + 1}`}
                  defaultValue={slide.text}
                  placeholder="Text (optional)"
                  onBlur={(event) => {
                    const text = event.target.value;
                    if (text !== slide.text) updateSlide(index, (s) => ({ ...s, text }));
                  }}
                />
                <select
                  aria-label={`Picture of slide ${index + 1}`}
                  value={slide.imageId ?? ''}
                  onChange={(event) => {
                    const imageId = event.target.value;
                    updateSlide(index, ({ imageId: _previous, ...rest }) =>
                      imageId ? { ...rest, imageId } : rest,
                    );
                  }}
                >
                  <option value="">No picture</option>
                  {slide.imageId && !pictures.some((p) => p.id === slide.imageId) && (
                    <option value={slide.imageId}>Missing picture</option>
                  )}
                  {pictures.map((picture) => (
                    <option key={picture.id} value={picture.id}>
                      {picture.fileName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="announcement-tools">
                <button
                  className="icon-button"
                  aria-label={`Move slide ${index + 1} up`}
                  title="Move up"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <Icon name="up" size={16} />
                </button>
                <button
                  className="icon-button"
                  aria-label={`Move slide ${index + 1} down`}
                  title="Move down"
                  disabled={index === item.slides.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <Icon name="down" size={16} />
                </button>
                <button
                  className="icon-button danger-text"
                  aria-label={`Remove slide ${index + 1}`}
                  title="Remove this slide"
                  onClick={() => setSlides((slides) => slides.filter((_, i) => i !== index))}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            </li>
          ))}
        </ol>
        {pictures.length === 0 && (
          <p className="muted small">Add pictures in Library → Media to use them on slides.</p>
        )}
      </div>
    </ItemView>
  );
}
