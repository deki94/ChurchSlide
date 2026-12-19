import { useEffect, useMemo, useState } from 'react';
import {
  describeArrangement,
  findSectionSlide,
  generateSongSlides,
  type Command,
  type LiveState,
  type Song,
} from '@churchslide/core';
import { SlideCard } from './SlideCard';

interface SongSlidesProps {
  songId: string;
  state: LiveState;
  send: (command: Command) => void;
  refreshKey: number;
}

/** Slide grid of the selected song (centre column, LIVE mode). */
export function SongSlides({ songId, state, send, refreshKey }: SongSlidesProps) {
  const [song, setSong] = useState<Song | null>(null);
  const [arrangementId, setArrangementId] = useState<string | undefined>(undefined);
  /** Which repeat of a slide was clicked (the same chorus text appears several times). */
  const [clickedIndex, setClickedIndex] = useState<number | null>(null);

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

  const liveText = state.layers.slide?.kind === 'text' ? state.layers.slide.text : null;
  const show = (index: number) => {
    const slide = slides[index];
    if (!slide) return;
    setClickedIndex(index);
    send({ type: 'slide.showText', text: slide.text });
  };
  const jump = (label: string) => {
    const index = findSectionSlide(slides, label, clickedIndex ?? -1);
    if (index >= 0) show(index);
  };
  const isLive = (index: number, text: string) =>
    liveText === text &&
    (clickedIndex === null || slides[clickedIndex]?.text !== text || clickedIndex === index);

  return (
    <div className="song-view">
      <header className="item-header">
        <div>
          <h1>{song.title}</h1>
          {song.authors.length > 0 && <p className="muted">{song.authors.join(', ')}</p>}
        </div>
        {song.arrangements.length > 1 && (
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
        )}
      </header>
      <div className="jump-bar" role="toolbar" aria-label="Jump to section">
        {jumpLabels.map((label) => (
          <button key={label} className="jump-button" onClick={() => jump(label)}>
            {label}
          </button>
        ))}
      </div>
      {slides.length === 0 ? (
        <p className="muted">This song has no lyrics yet. Switch to Edit to add them.</p>
      ) : (
        <div className="slide-grid">
          {slides.map((slide) => (
            <SlideCard
              key={slide.index}
              label={
                slide.slidesInSection > 1
                  ? `${slide.sectionLabel} (${slide.slideInSection + 1}/${slide.slidesInSection})`
                  : slide.sectionLabel
              }
              text={slide.text}
              live={isLive(slide.index, slide.text)}
              onClick={() => show(slide.index)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
