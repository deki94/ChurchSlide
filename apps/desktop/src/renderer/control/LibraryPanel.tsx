import { useEffect, useState, type ReactNode } from 'react';
import type { SongSummary } from '@churchslide/core';
import type { ThemesSnapshot } from '../../shared/ipc';
import { isDev } from '../page-params';

export type Selection =
  | { kind: 'none' }
  | { kind: 'song'; id: string; itemId?: string }
  | { kind: 'theme'; id: string }
  | { kind: 'media'; itemId: string }
  | { kind: 'announcement'; itemId: string };

type Tab = 'songs' | 'media' | 'themes';
const TAB_LABEL: Record<Tab, string> = {
  songs: 'Songs',
  media: 'Media',
  themes: 'Themes',
};

interface LibraryPanelProps {
  selection: Selection;
  onSelect: (selection: Selection) => void;
  /** Changes whenever songs were saved, so the list reloads. */
  refreshKey: number;
  onCreateSong: () => void;
  themes: ThemesSnapshot;
  onCreateTheme: () => void;
  onSongsChanged: () => void;
  /** Adds a song to the open service order; absent when none is open. */
  onAddSong?: (songId: string) => void;
  /** Content of the Media tab. */
  media: ReactNode;
  drawer: { open: boolean; toggle: () => void; openDrawer: () => void };
}

/** Library drawer at the bottom: Songs, Media, Themes (Bible and Timers come later). */
export function LibraryPanel({
  selection,
  onSelect,
  refreshKey,
  onCreateSong,
  themes,
  onCreateTheme,
  onSongsChanged,
  onAddSong,
  media,
  drawer,
}: LibraryPanelProps) {
  const [tab, setTab] = useState<Tab>('songs');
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

  const chooseTab = (next: Tab) => {
    setTab(next);
    drawer.openDrawer();
  };

  return (
    <div className="library">
      <div className="drawer-bar">
        <div className="tabs" role="tablist">
          {(['songs', 'media', 'themes'] as const).map((value) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? 'tab active' : 'tab'}
              onClick={() => chooseTab(value)}
            >
              {TAB_LABEL[value]}
            </button>
          ))}
        </div>
        <span className="spacer" />
        {drawer.open && tab === 'songs' && (
          <div className="library-search">
            <input
              id="library-search"
              type="search"
              placeholder="Search title or lyrics…  (Ctrl+F)"
              aria-label="Search songs"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button className="small-button" onClick={onCreateSong}>
              New song
            </button>
          </div>
        )}
        <button
          className="small-button"
          aria-expanded={drawer.open}
          title="Show or hide the library (Ctrl+D)"
          onClick={drawer.toggle}
        >
          {drawer.open ? 'Hide ▾' : 'Library ▴'}
        </button>
      </div>
      {!drawer.open ? null : tab === 'songs' ? (
        <>
          <ul className="song-list" aria-label="Songs">
            {songs.map((song) => (
              <li key={song.id} className="song-row">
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
                {onAddSong && (
                  <button
                    className="small-button add-to-service"
                    aria-label={`Add ${song.title} to the service`}
                    title="Add to the service"
                    onClick={() => onAddSong(song.id)}
                  >
                    +
                  </button>
                )}
              </li>
            ))}
          </ul>
          {songs.length === 0 && (
            <p className="muted small">
              {query ? 'No songs found.' : 'No songs yet. Press “New song” to add one.'}
            </p>
          )}
          {isDev && (
            <button
              className="link-button"
              onClick={() => void window.churchslide.songs.addSamples().then(onSongsChanged)}
            >
              Add sample songs (development)
            </button>
          )}
        </>
      ) : tab === 'media' ? (
        media
      ) : (
        <>
          <button className="small-button" onClick={onCreateTheme}>
            New theme
          </button>
          <ul className="song-list" aria-label="Themes">
            {themes.themes.map((theme) => (
              <li key={theme.id}>
                <button
                  className={
                    selection.kind === 'theme' && selection.id === theme.id
                      ? 'song-item selected'
                      : 'song-item'
                  }
                  onClick={() => onSelect({ kind: 'theme', id: theme.id })}
                >
                  <span className="song-title">{theme.name}</span>
                  <span className="muted">
                    {[
                      themes.defaults.song === theme.id ? 'Songs' : null,
                      themes.defaults.text === theme.id ? 'Text' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '\u00a0'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
