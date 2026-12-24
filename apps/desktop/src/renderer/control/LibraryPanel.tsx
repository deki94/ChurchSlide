import { useEffect, useState, type ReactNode } from 'react';
import type { Song, SongSummary } from '@churchslide/core';
import type { ThemesSnapshot } from '../../shared/ipc';
import { isDev } from '../page-params';
import { Icon, type IconName } from './Icon';

export type Selection =
  | { kind: 'none' }
  | { kind: 'song'; id: string; itemId?: string }
  | { kind: 'theme'; id: string }
  | { kind: 'media'; itemId: string }
  | { kind: 'announcement'; itemId: string }
  | { kind: 'countdown'; itemId: string };

type Tab = 'songs' | 'media' | 'themes';
const TABS: readonly { tab: Tab; label: string; icon: IconName }[] = [
  { tab: 'songs', label: 'Songs', icon: 'song' },
  { tab: 'media', label: 'Media', icon: 'image' },
  { tab: 'themes', label: 'Themes', icon: 'theme' },
];

export type MediaFilter = 'all' | 'image' | 'video';
type SongFilter = 'all' | 'service' | 'recent';

const RECENT_DAYS = 14;

interface LibraryPanelProps {
  selection: Selection;
  onSelect: (selection: Selection) => void;
  /** Changes whenever songs were saved, so the list reloads. */
  refreshKey: number;
  onCreateSong: () => void;
  /** Opens the selected song in the Edit view. */
  onEditSong: () => void;
  themes: ThemesSnapshot;
  onCreateTheme: () => void;
  onSongsChanged: () => void;
  /** Adds a song to the open service order; absent when none is open. */
  onAddSong?: (songId: string) => void;
  /** Songs in the open service, for the "In this service" list. */
  serviceSongIds: ReadonlySet<string>;
  /** Content of the Media tab for the chosen kind of file. */
  renderMedia: (filter: MediaFilter) => ReactNode;
  mediaCounts: Record<MediaFilter, number>;
  drawer: { open: boolean; toggle: () => void; openDrawer: () => void };
}

/** "Today 10:42" or a short date. */
export function formatChanged(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? `Today ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Library drawer at the bottom: tabs with icons, lists on the left, items, details on the right. */
export function LibraryPanel({
  selection,
  onSelect,
  refreshKey,
  onCreateSong,
  onEditSong,
  themes,
  onCreateTheme,
  onSongsChanged,
  onAddSong,
  serviceSongIds,
  renderMedia,
  mediaCounts,
  drawer,
}: LibraryPanelProps) {
  const [tab, setTab] = useState<Tab>('songs');
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [songFilter, setSongFilter] = useState<SongFilter>('all');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [recentSince] = useState(() => Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000);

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

  const songLists: Record<SongFilter, SongSummary[]> = {
    all: songs,
    service: songs.filter((song) => serviceSongIds.has(song.id)),
    recent: songs.filter((song) => Date.parse(song.updatedAt) >= recentSince),
  };
  const shownSongs = songLists[songFilter];
  const selectedSongId = selection.kind === 'song' ? selection.id : null;

  return (
    <div className="library">
      <div className="drawer-bar">
        <div className="tabs drawer-tabs" role="tablist" aria-label="Library">
          {TABS.map(({ tab: value, label, icon }) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? 'tab active' : 'tab'}
              onClick={() => chooseTab(value)}
            >
              <Icon name={icon} size={16} />
              {label}
            </button>
          ))}
        </div>
        <span className="spacer" />
        {drawer.open && tab === 'songs' && (
          <label className="search-box">
            <Icon name="search" size={16} />
            <input
              id="library-search"
              type="search"
              placeholder="Search title or lyrics  (Ctrl+F)"
              aria-label="Search songs"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        )}
        <button
          className="icon-button"
          aria-expanded={drawer.open}
          aria-label={drawer.open ? 'Hide the library' : 'Show the library'}
          title="Show or hide the library (Ctrl+D)"
          onClick={drawer.toggle}
        >
          <Icon name={drawer.open ? 'chevronDown' : 'up'} />
        </button>
      </div>
      {drawer.open && (
        <div className="library-body">
          {tab === 'songs' && (
            <>
              <SideList
                label="Song lists"
                items={[
                  { id: 'all', label: 'All songs', icon: 'song', count: songLists.all.length },
                  {
                    id: 'service',
                    label: 'In this service',
                    icon: 'service',
                    count: songLists.service.length,
                  },
                  {
                    id: 'recent',
                    label: 'Changed lately',
                    icon: 'clock',
                    count: songLists.recent.length,
                  },
                ]}
                value={songFilter}
                onChange={setSongFilter}
                footer={
                  <button className="primary" onClick={onCreateSong}>
                    <Icon name="plus" size={16} />
                    New song
                  </button>
                }
              />
              <div className="library-main">
                <div className="library-columns" aria-hidden="true">
                  <span>Name</span>
                  <span>First line</span>
                  <span>Changed</span>
                </div>
                <ul className="song-list" aria-label="Songs">
                  {shownSongs.map((song) => (
                    <li key={song.id} className="song-row">
                      <button
                        className={selectedSongId === song.id ? 'song-item selected' : 'song-item'}
                        onClick={() => onSelect({ kind: 'song', id: song.id })}
                        onDoubleClick={() => onAddSong?.(song.id)}
                        title={onAddSong ? 'Double-click to add to the service' : undefined}
                      >
                        <span className="song-title">{song.title}</span>
                        <span className="muted song-line">
                          {song.firstLine || song.authors.join(', ')}
                        </span>
                        <span className="muted song-changed">{formatChanged(song.updatedAt)}</span>
                      </button>
                      {onAddSong && (
                        <button
                          className="icon-button add-to-service"
                          aria-label={`Add ${song.title} to the service`}
                          title="Add to the service"
                          onClick={() => onAddSong(song.id)}
                        >
                          <Icon name="plus" size={16} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {shownSongs.length === 0 && (
                  <p className="muted small library-empty">
                    {query
                      ? 'No songs found.'
                      : songFilter === 'all'
                        ? 'No songs yet. Press “New song” to add one.'
                        : 'No songs here.'}
                  </p>
                )}
                {isDev && (
                  <button
                    className="link-button library-empty"
                    onClick={() => void window.churchslide.songs.addSamples().then(onSongsChanged)}
                  >
                    Add sample songs (development)
                  </button>
                )}
              </div>
              <SongInfo
                songId={selectedSongId}
                refreshKey={refreshKey}
                onEdit={onEditSong}
                {...(onAddSong ? { onAdd: onAddSong } : {})}
              />
            </>
          )}
          {tab === 'media' && (
            <>
              <SideList
                label="Media lists"
                items={[
                  { id: 'all', label: 'All media', icon: 'image', count: mediaCounts.all },
                  { id: 'image', label: 'Pictures', icon: 'image', count: mediaCounts.image },
                  { id: 'video', label: 'Videos', icon: 'video', count: mediaCounts.video },
                ]}
                value={mediaFilter}
                onChange={setMediaFilter}
              />
              <div className="library-main">{renderMedia(mediaFilter)}</div>
            </>
          )}
          {tab === 'themes' && (
            <>
              <SideList
                label="Theme lists"
                items={[
                  { id: 'all', label: 'All themes', icon: 'theme', count: themes.themes.length },
                ]}
                value="all"
                onChange={() => undefined}
                footer={
                  <button className="primary" onClick={onCreateTheme}>
                    <Icon name="plus" size={16} />
                    New theme
                  </button>
                }
              />
              <div className="library-main">
                <ul className="song-list theme-list" aria-label="Themes">
                  {themes.themes.map((theme) => (
                    <li key={theme.id} className="song-row">
                      <button
                        className={
                          selection.kind === 'theme' && selection.id === theme.id
                            ? 'song-item selected'
                            : 'song-item'
                        }
                        onClick={() => onSelect({ kind: 'theme', id: theme.id })}
                      >
                        <span className="song-title">{theme.name}</span>
                        <span className="muted song-line">
                          {[
                            themes.defaults.song === theme.id ? 'Default for songs' : null,
                            themes.defaults.text === theme.id ? 'Default for text' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || '\u00a0'}
                        </span>
                        <span className="muted song-changed">{formatChanged(theme.updatedAt)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface SideItem<T extends string> {
  id: T;
  label: string;
  icon: IconName;
  count: number;
}

function SideList<T extends string>({
  label,
  items,
  value,
  onChange,
  footer,
}: {
  label: string;
  items: SideItem<T>[];
  value: T;
  onChange: (value: T) => void;
  footer?: ReactNode;
}) {
  return (
    <nav className="library-side" aria-label={label}>
      <ul className="side-list">
        {items.map((item) => (
          <li key={item.id}>
            <button
              className={item.id === value ? 'side-item active' : 'side-item'}
              aria-current={item.id === value || undefined}
              onClick={() => onChange(item.id)}
            >
              <Icon name={item.icon} size={16} />
              <span className="side-label">{item.label}</span>
              <span className="side-count">{item.count}</span>
            </button>
          </li>
        ))}
      </ul>
      {footer && <div className="side-footer">{footer}</div>}
    </nav>
  );
}

/** Details of the selected song, or a big clock when none is selected. */
function SongInfo({
  songId,
  refreshKey,
  onEdit,
  onAdd,
}: {
  songId: string | null;
  refreshKey: number;
  onEdit: () => void;
  onAdd?: (songId: string) => void;
}) {
  const [song, setSong] = useState<Song | null>(null);
  useEffect(() => {
    if (!songId) return;
    let active = true;
    void window.churchslide.songs.get(songId).then((loaded) => {
      if (active) setSong(loaded);
    });
    return () => {
      active = false;
    };
  }, [songId, refreshKey]);

  const shown = songId && song?.id === songId ? song : null;
  if (!shown) return <LibraryClock />;
  const slides = shown.sections.reduce((sum, section) => sum + section.slides.length, 0);
  const rows: [string, string][] = [
    ['Author', shown.authors.join(', ') || '—'],
    ['Parts', String(shown.sections.length)],
    ['Slides', String(slides)],
    ...(shown.ccliNumber ? ([['CCLI', shown.ccliNumber]] as [string, string][]) : []),
    ['Changed', formatChanged(shown.updatedAt)],
  ];
  return (
    <aside className="library-info" aria-label="Song details">
      <strong className="info-title">{shown.title}</strong>
      <dl>
        {rows.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="info-actions">
        {onAdd && (
          <button className="primary" onClick={() => onAdd(shown.id)}>
            <Icon name="plus" size={16} />
            Add to service
          </button>
        )}
        <button onClick={onEdit}>
          <Icon name="edit" size={16} />
          Edit
        </button>
      </div>
    </aside>
  );
}

function LibraryClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <aside className="library-info library-clock" aria-label="Clock">
      <span className="clock-time">
        {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
      </span>
      <span className="muted">
        {now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
      </span>
    </aside>
  );
}
