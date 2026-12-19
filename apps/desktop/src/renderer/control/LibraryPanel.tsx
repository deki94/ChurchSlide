import { useEffect, useState } from 'react';
import type { SongSummary } from '@churchslide/core';

export type Selection = { kind: 'text' } | { kind: 'song'; id: string };

interface LibraryPanelProps {
  selection: Selection;
  onSelect: (selection: Selection) => void;
  /** Changes whenever songs were saved, so the list reloads. */
  refreshKey: number;
  onCreateSong: () => void;
}

/** Library (left column): Songs and quick Text. Bible, Media and Timers come later. */
export function LibraryPanel({ selection, onSelect, refreshKey, onCreateSong }: LibraryPanelProps) {
  const [tab, setTab] = useState<'songs' | 'text'>('songs');
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState<SongSummary[]>([]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void window.churchslide.songs.search(query).then((result) => {
        if (active) setSongs(result);
      });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, refreshKey]);

  const chooseTab = (next: 'songs' | 'text') => {
    setTab(next);
    if (next === 'text') onSelect({ kind: 'text' });
  };

  return (
    <div className="library">
      <h2>Library</h2>
      <div className="tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'songs'}
          className={tab === 'songs' ? 'tab active' : 'tab'}
          onClick={() => chooseTab('songs')}
        >
          Songs
        </button>
        <button
          role="tab"
          aria-selected={tab === 'text'}
          className={tab === 'text' ? 'tab active' : 'tab'}
          onClick={() => chooseTab('text')}
        >
          Text
        </button>
      </div>
      {tab === 'songs' ? (
        <>
          <div className="library-search">
            <input
              type="search"
              placeholder="Search title or lyrics…"
              aria-label="Search songs"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button className="small-button" onClick={onCreateSong}>
              New song
            </button>
          </div>
          <ul className="song-list" aria-label="Songs">
            {songs.map((song) => (
              <li key={song.id}>
                <button
                  className={
                    selection.kind === 'song' && selection.id === song.id
                      ? 'song-item selected'
                      : 'song-item'
                  }
                  onClick={() => onSelect({ kind: 'song', id: song.id })}
                >
                  <span className="song-title">{song.title}</span>
                  <span className="muted">{song.firstLine || song.authors.join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
          {songs.length === 0 && (
            <p className="muted small">
              {query ? 'No songs found.' : 'No songs yet. Press “New song” to add one.'}
            </p>
          )}
        </>
      ) : (
        <p className="muted small">Type any text in the middle and show it with Ctrl+Enter.</p>
      )}
    </div>
  );
}
