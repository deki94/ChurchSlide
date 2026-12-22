import { useEffect, useMemo, useState } from 'react';
import {
  describeArrangement,
  findSectionSlide,
  generateSongSlides,
  type Command,
  type LiveState,
  type Song,
} from '@churchslide/core';
import type { ThemesSnapshot } from '../../shared/ipc';
import { resolveStyle } from './use-themes';
import { ItemView, useGridZoom } from './ItemView';
import { SlideCard } from './SlideCard';

interface SongSlidesProps {
  songId: string;
  state: LiveState;
  send: (command: Command) => void;
  refreshKey: number;
  themes: ThemesSnapshot;
  /** When opened from the service order: that item's arrangement and theme. */
  item?: { id: string; arrangementId?: string; themeId?: string };
}

/** Slide grid of the selected song (centre column, LIVE mode). */
export function SongSlides({ songId, state, send, refreshKey, themes, item }: SongSlidesProps) {
  const [song, setSong] = useState<Song | null>(null);
  const [arrangementId, setArrangementId] = useState<string | undefined>(item?.arrangementId);
  const zoom = useGridZoom();

  useEffect(() => {
    let active = true;
    void window.churchslide.songs.get(songId).then((loaded) => {
      if (active) setSong(loaded);
    });
    return () => {
      active = false;
    };
  }, [songId, refreshKey]);

  const slides = useMemo(
    () => (song ? generateSongSlides(song, arrangementId) : []),
    [song, arrangementId],
  );
  const jumpLabels = useMemo(() => [...new Set(slides.map((slide) => slide.shortLabel))], [slides]);

  if (!song) return <p className="muted">Loading…</p>;

  const effectiveArrangement = arrangementId ?? song.defaultArrangementId;
  const presentation = state.presentation;
  const liveIndex =
    presentation?.source.kind === 'song' &&
    presentation.source.id === song.id &&
    presentation.source.itemId === item?.id &&
    (presentation.source.arrangementId ?? song.defaultArrangementId) === effectiveArrangement
      ? presentation.index
      : null;
  const slideVisible = state.layers.slide !== null;
  const style = resolveStyle(themes, item?.themeId ?? song.themeId, 'song');
  const partOf = (label: string) => slides.find((slide) => slide.shortLabel === label)?.sectionKind;

  const show = (index: number) => {
    if (liveIndex !== null) {
      send({ type: 'presentation.goto', index });
      return;
    }
    send({
      type: 'presentation.show',
      source: {
        kind: 'song',
        id: song.id,
        title: song.title,
        arrangementId: effectiveArrangement,
        ...(item ? { itemId: item.id } : {}),
      },
      slides: slides.map((slide) => ({ label: slide.sectionLabel, text: slide.text })),
      index,
      style,
    });
  };
  const jump = (label: string) => {
    const index = findSectionSlide(slides, label, liveIndex ?? -1);
    if (index >= 0) show(index);
  };

  return (
    <ItemView
      title={song.title}
      subtitle={song.authors.join(', ') || undefined}
      zoom={zoom}
      actions={
        song.arrangements.length > 1 && (
          <select
            aria-label="Arrangement"
            value={arrangementId ?? song.defaultArrangementId}
            onChange={(event) => setArrangementId(event.target.value)}
          >
            {song.arrangements.map((arrangement) => (
              <option key={arrangement.id} value={arrangement.id}>
                {arrangement.name} · {describeArrangement(song, arrangement.id)}
              </option>
            ))}
          </select>
        )
      }
      tools={
        <div className="jump-bar" role="toolbar" aria-label="Jump to section">
          {jumpLabels.map((label) => (
            <button
              key={label}
              className={`jump-button part-${partOf(label) ?? 'other'}`}
              onClick={() => jump(label)}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      {slides.length === 0 ? (
        <p className="muted">This song has no lyrics yet. Switch to Edit to add them.</p>
      ) : (
        <div className="slide-grid">
          {slides.map((slide) => (
            <SlideCard
              key={slide.index}
              number={slide.index + 1}
              label={slide.sectionLabel}
              {...(slide.slidesInSection > 1
                ? { detail: `${slide.slideInSection + 1}/${slide.slidesInSection}` }
                : {})}
              text={slide.text}
              style={style}
              background={state.layers.background}
              part={slide.sectionKind}
              live={liveIndex === slide.index}
              dimmed={liveIndex === slide.index && !slideVisible}
              onClick={() => show(slide.index)}
            />
          ))}
        </div>
      )}
    </ItemView>
  );
}
