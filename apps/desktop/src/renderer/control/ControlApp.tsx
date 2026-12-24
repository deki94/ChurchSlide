import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addItem,
  crossItemCommand,
  nextSlidePreview,
  updateItem,
  type Command,
  type ItemContext,
  type Song,
} from '@churchslide/core';
import { FittedCanvas, SlideView } from '@churchslide/render';
import { mediaUrl, thumbnailUrl } from '../../shared/media';
import { isBenchmark } from '../page-params';
import { useLiveState } from '../use-live-state';
import { BackupsPanel } from './BackupsPanel';
import { BenchmarkPanel } from './BenchmarkPanel';
import { LibraryPanel, type Selection } from './LibraryPanel';
import { MediaPanel } from './MediaPanel';
import { useMedia } from './use-media';
import { useDrawer } from './use-drawer';
import { NewSongDialog } from './NewSongDialog';
import { useVideoClock } from './use-video-clock';
import { VideoItem } from './VideoItem';
import { AnnouncementItem } from './AnnouncementItem';
import { CountdownItem } from './CountdownItem';
import { OutputsPanel } from './OutputsPanel';
import { Icon } from './Icon';
import { PanicBar } from './PanicBar';
import { RightTabs } from './RightTabs';
import { ServiceOrder } from './ServiceOrder';
import { usePlaylist } from './use-playlist';
import { SongEditor } from './SongEditor';
import { SongSlides } from './SongSlides';
import { StartupBanner } from './StartupBanner';
import { StatusBar } from './StatusBar';
import { TopBar, type WorkMode } from './TopBar';
import { isTextField, useShortcuts } from './use-shortcuts';
import { ThemeEditor } from './ThemeEditor';
import { resolveStyle, useThemes } from './use-themes';

/** Operator window (layout: docs/ui/operator-window.md). */
export function ControlApp() {
  const state = useLiveState();
  const [mode, setMode] = useState<WorkMode>('live');
  const [selection, setSelection] = useState<Selection>({ kind: 'none' });
  const [songsVersion, setSongsVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const send = useCallback((command: Command) => {
    void window.churchslide.dispatch(command).then((result) => {
      setError(result.ok ? null : result.error);
    });
  }, []);

  const songsChanged = useCallback(() => setSongsVersion((v) => v + 1), []);
  const { snapshot: themes, reload: reloadThemes } = useThemes();
  const playlistApi = usePlaylist();
  const media = useMedia();
  const drawer = useDrawer();
  // Ctrl+D shows/hides the library, Ctrl+F searches songs (as in other presentation apps).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'd') {
        event.preventDefault();
        drawer.toggle();
      } else if (key === 'f') {
        event.preventDefault();
        drawer.openDrawer();
        requestAnimationFrame(() => document.getElementById('library-search')?.focus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);
  const mediaCounts = useMemo(
    () => ({
      all: media.assets.length,
      image: media.assets.filter((asset) => asset.kind === 'image').length,
      video: media.assets.filter((asset) => asset.kind === 'video').length,
    }),
    [media.assets],
  );
  const serviceSongIds = useMemo(
    () =>
      new Set(
        (playlistApi.playlist?.items ?? []).flatMap((item) =>
          item.kind === 'song' ? [item.songId] : [],
        ),
      ),
    [playlistApi.playlist],
  );
  const mediaNames = useMemo(
    () => new Map(media.assets.map((asset) => [asset.id, asset.fileName])),
    [media.assets],
  );
  const [songTitles, setSongTitles] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let active = true;
    void window.churchslide.songs.search('').then((list) => {
      if (active) setSongTitles(new Map(list.map((song) => [song.id, song.title])));
    });
    return () => {
      active = false;
    };
  }, [songsVersion]);
  const playlistItem =
    selection.kind === 'song' && selection.itemId
      ? playlistApi.playlist?.items.find((item) => item.id === selection.itemId)
      : undefined;
  const songItem = playlistItem?.kind === 'song' ? playlistItem : undefined;

  // Songs of the open service, so Next/Previous can move from one item to the next (5.3).
  const [playlistSongs, setPlaylistSongs] = useState<ReadonlyMap<string, Song>>(new Map());
  const playlistSongIds = useMemo(
    () =>
      [
        ...new Set(
          (playlistApi.playlist?.items ?? []).flatMap((item) =>
            item.kind === 'song' ? [item.songId] : [],
          ),
        ),
      ].join(','),
    [playlistApi.playlist],
  );
  useEffect(() => {
    let active = true;
    const ids = playlistSongIds ? playlistSongIds.split(',') : [];
    void Promise.all(ids.map((id) => window.churchslide.songs.get(id))).then((songs) => {
      if (!active) return;
      setPlaylistSongs(new Map(songs.flatMap((song) => (song ? [[song.id, song]] : []))));
    });
    return () => {
      active = false;
    };
  }, [playlistSongIds, songsVersion]);

  const itemContext: ItemContext = {
    items: playlistApi.playlist?.items ?? [],
    songs: playlistSongs,
    styleFor: (item, song) =>
      song
        ? resolveStyle(themes, item.themeId ?? song.themeId, 'song')
        : resolveStyle(themes, item.themeId, 'text'),
    media: media.byId,
  };
  const navigation = {
    presentation: state.presentation,
    slideVisible: state.layers.slide !== null,
  };

  /** Keyboard commands: Next/Previous continue into the next/previous item of the service. */
  const sendFromKeyboard = (command: Command) => {
    const crossing = crossItemCommand(command, navigation, itemContext);
    if (crossing?.type === 'presentation.show' && crossing.source.itemId) {
      setSelection(
        crossing.source.kind === 'video'
          ? { kind: 'media', itemId: crossing.source.itemId }
          : crossing.source.kind === 'slides'
            ? { kind: 'announcement', itemId: crossing.source.itemId }
            : crossing.source.kind === 'timer'
              ? { kind: 'countdown', itemId: crossing.source.itemId }
              : { kind: 'song', id: crossing.source.id, itemId: crossing.source.itemId },
      );
    }
    send(crossing ?? command);
  };

  // Live video: estimated position for the controls; "go to next item" when it ends (6.3).
  const liveVideo = state.layers.slide?.kind === 'video' ? state.layers.slide : null;
  const clock = useVideoClock(
    liveVideo,
    liveVideo ? (media.byId.get(liveVideo.mediaId)?.durationMs ?? null) : null,
  );
  const liveItem = playlistApi.playlist?.items.find(
    (item) => item.id === state.presentation?.source.itemId,
  );
  const autoAdvanceFor =
    clock?.ended && liveVideo && liveItem?.kind === 'media' && liveItem.autoAdvance
      ? liveVideo.playback.sync
      : null;
  const sendFromKeyboardRef = useRef(sendFromKeyboard);
  useEffect(() => {
    sendFromKeyboardRef.current = sendFromKeyboard;
  });
  const advancedFor = useRef<number | null>(null);
  useEffect(() => {
    if (autoAdvanceFor === null || advancedFor.current === autoAdvanceFor) return;
    advancedFor.current = autoAdvanceFor;
    sendFromKeyboardRef.current({ type: 'presentation.next' });
  }, [autoAdvanceFor]);
  // Countdown set to "go to the next item": move on at 0:00 (7.2). Only when it was still
  // running when it went live, so starting one for a time already passed does not skip it.
  const liveSource = state.presentation?.source;
  const timerEnd =
    liveSource?.kind === 'timer' &&
    liveSource.onEnd === 'next' &&
    liveSource.timer.kind === 'countdown' &&
    state.layers.slide?.kind === 'timer'
      ? liveSource.timer.endsAt
      : null;
  useEffect(() => {
    if (timerEnd === null) return;
    const left = timerEnd - Date.now();
    if (left <= 0) return;
    const handle = setTimeout(
      () => sendFromKeyboardRef.current({ type: 'presentation.next' }),
      left + 50,
    );
    return () => clearTimeout(handle);
  }, [timerEnd]);
  useShortcuts(state, sendFromKeyboard);

  // ↑ / ↓ pick the previous / next item of the service (shown in the middle, not live yet).
  const selectedItemId =
    selection.kind === 'song' ||
    selection.kind === 'media' ||
    selection.kind === 'announcement' ||
    selection.kind === 'countdown'
      ? (selection.itemId ?? null)
      : null;
  const stepItemRef = useRef<(direction: 1 | -1) => void>(() => undefined);
  useEffect(() => {
    stepItemRef.current = (direction) => {
      const items = playlistApi.playlist?.items ?? [];
      const selectable = items.filter(
        (item) =>
          item.kind === 'song' ||
          item.kind === 'media' ||
          item.kind === 'slides' ||
          item.kind === 'countdown',
      );
      const from = selectedItemId ?? state.presentation?.source.itemId ?? null;
      const index = selectable.findIndex((item) => item.id === from);
      const target =
        index < 0
          ? selectable[direction === 1 ? 0 : selectable.length - 1]
          : selectable[index + direction];
      if (!target) return;
      if (target.kind === 'song') {
        setSelection({ kind: 'song', id: target.songId, itemId: target.id });
      } else if (target.kind === 'media') {
        setSelection({ kind: 'media', itemId: target.id });
      } else if (target.kind === 'countdown') {
        setSelection({ kind: 'countdown', itemId: target.id });
      } else {
        setSelection({ kind: 'announcement', itemId: target.id });
      }
    };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || isTextField(event.target)) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        stepItemRef.current(event.key === 'ArrowDown' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const next = nextSlidePreview(navigation, itemContext);

  const createTheme = async () => {
    const from = selection.kind === 'theme' ? selection.id : themes.defaults.song;
    const result = await window.churchslide.themes.create(from);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    reloadThemes();
    setSelection({ kind: 'theme', id: result.theme.id });
  };

  const [newSongOpen, setNewSongOpen] = useState(false);
  const createSong = async (title: string, lyrics: string) => {
    setNewSongOpen(false);
    const result = await window.churchslide.songs.create(title, lyrics);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    songsChanged();
    setSelection({ kind: 'song', id: result.song.id });
    // Pasted lyrics are ready to show; an empty song is written in Edit.
    setMode(lyrics.trim() ? 'live' : 'edit');
  };

  const copyDiagnostics = async () => {
    await window.churchslide.diagnostics.copy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const modeLabel =
    state.screenMode === 'black' ? 'BLACK' : state.screenMode === 'logo' ? 'LOGO' : null;

  let centre;
  if (selection.kind === 'none') {
    centre = (
      <div className="empty-centre">
        <p>Pick a song, video or text in the service order or the library.</p>
        <p className="muted small">New text: “+ Text” under the service order.</p>
      </div>
    );
  } else if (selection.kind === 'media') {
    const item = playlistApi.playlist?.items.find((i) => i.id === selection.itemId);
    centre =
      item?.kind === 'media' ? (
        <VideoItem
          key={item.id}
          item={item}
          asset={media.byId.get(item.mediaId)}
          state={state}
          clock={clock}
          send={send}
          onChange={(update) =>
            playlistApi.change((p) =>
              updateItem(p, item.id, (current) =>
                current.kind === 'media' ? update(current) : current,
              ),
            )
          }
        />
      ) : (
        <p className="muted">This item is no longer in the service.</p>
      );
  } else if (selection.kind === 'announcement') {
    const item = playlistApi.playlist?.items.find((i) => i.id === selection.itemId);
    centre =
      item?.kind === 'slides' ? (
        <AnnouncementItem
          key={item.id}
          item={item}
          mode={mode}
          state={state}
          send={send}
          media={media.byId}
          style={resolveStyle(themes, item.themeId, 'text')}
          onChange={(update) =>
            playlistApi.change((p) =>
              updateItem(p, item.id, (current) =>
                current.kind === 'slides' ? update(current) : current,
              ),
            )
          }
        />
      ) : (
        <p className="muted">This item is no longer in the service.</p>
      );
  } else if (selection.kind === 'countdown') {
    const item = playlistApi.playlist?.items.find((i) => i.id === selection.itemId);
    centre =
      item?.kind === 'countdown' ? (
        <CountdownItem
          key={item.id}
          item={item}
          mode={mode}
          media={media.byId}
          state={state}
          send={send}
          style={resolveStyle(themes, item.themeId, 'text')}
          onChange={(update) =>
            playlistApi.change((p) =>
              updateItem(p, item.id, (current) =>
                current.kind === 'countdown' ? update(current) : current,
              ),
            )
          }
        />
      ) : (
        <p className="muted">This item is no longer in the service.</p>
      );
  } else if (selection.kind === 'theme') {
    const exists = themes.themes.some((theme) => theme.id === selection.id);
    centre = !exists ? (
      <p className="muted">Loading…</p>
    ) : (
      <ThemeEditor
        key={selection.id}
        themeId={selection.id}
        snapshot={themes}
        onChanged={reloadThemes}
        onDeleted={() => {
          reloadThemes();
          setSelection({ kind: 'none' });
        }}
      />
    );
  } else if (mode === 'edit') {
    centre = (
      <SongEditor
        key={selection.id}
        songId={selection.id}
        themes={themes}
        onSaved={songsChanged}
        onDeleted={() => {
          songsChanged();
          setSelection({ kind: 'none' });
        }}
      />
    );
  } else {
    centre = (
      <SongSlides
        key={`${selection.id}-${selection.itemId ?? ''}-${songItem?.arrangementId ?? ''}`}
        songId={selection.id}
        state={state}
        send={send}
        refreshKey={songsVersion}
        themes={themes}
        {...(songItem
          ? {
              item: {
                id: songItem.id,
                ...(songItem.arrangementId ? { arrangementId: songItem.arrangementId } : {}),
                ...(songItem.themeId ? { themeId: songItem.themeId } : {}),
              },
            }
          : {})}
      />
    );
  }

  return (
    <div className={`app mode-${mode}`}>
      <StartupBanner />
      <TopBar mode={mode} setMode={setMode} />
      <main className="workspace">
        <aside className="panel left">
          <ServiceOrder
            api={playlistApi}
            selection={selection}
            onSelect={setSelection}
            themes={themes}
            songTitles={songTitles}
            mediaNames={mediaNames}
            liveItemId={state.presentation?.source.itemId ?? null}
          />
        </aside>

        <section className="panel centre">
          {centre}
          {error && <p className="error">{error}</p>}
        </section>

        <section
          className={drawer.open ? 'panel drawer' : 'panel drawer closed'}
          style={drawer.open ? { height: drawer.height } : undefined}
          aria-label="Library"
        >
          {drawer.open && (
            <div
              className="drawer-handle"
              role="separator"
              aria-label="Resize library"
              onPointerDown={drawer.startResize}
            />
          )}
          <LibraryPanel
            drawer={drawer}
            selection={selection}
            onSelect={setSelection}
            refreshKey={songsVersion}
            onCreateSong={() => setNewSongOpen(true)}
            themes={themes}
            onCreateTheme={() => void createTheme()}
            onSongsChanged={songsChanged}
            mediaCounts={mediaCounts}
            serviceSongIds={serviceSongIds}
            onEditSong={() => setMode('edit')}
            renderMedia={(filter) => (
              <MediaPanel
                filter={filter}
                state={state}
                send={send}
                media={media}
                {...(playlistApi.playlist
                  ? {
                      onAddToService: (mediaId: string) =>
                        playlistApi.change((p) =>
                          addItem(p, {
                            kind: 'media',
                            mediaId,
                            loop: false,
                            autoAdvance: false,
                            audio: true,
                          }),
                        ),
                    }
                  : {})}
              />
            )}
            {...(playlistApi.playlist
              ? {
                  onAddSong: (songId: string) =>
                    playlistApi.change((p) => addItem(p, { kind: 'song', songId })),
                }
              : {})}
          />
        </section>

        <aside className="panel right">
          <div className="output-head">
            <span className={state.layers.slide || state.layers.background ? 'dot on' : 'dot'} />
            <span className="output-title">Output</span>
            {modeLabel && <span className="mode-badge">{modeLabel}</span>}
          </div>
          <div
            className={
              state.layers.slide || state.layers.background || modeLabel
                ? 'preview on-air'
                : 'preview'
            }
          >
            <FittedCanvas>
              <SlideView
                state={state}
                resolveMediaUrl={mediaUrl}
                resolveThumbnailUrl={thumbnailUrl}
                videoMode="placeholder"
              />
            </FittedCanvas>
          </div>
          <div className="step-bar" role="toolbar" aria-label="Slides">
            <button
              className="icon-button"
              aria-label="Previous slide"
              onClick={() => sendFromKeyboard({ type: 'presentation.previous' })}
              title="Previous slide (← or Page Up)"
            >
              <Icon name="previous" size={22} />
            </button>
            <span className="step-label">
              {state.presentation?.source.title ?? 'Nothing on screen'}
            </span>
            <button
              className="icon-button"
              aria-label="Next slide"
              onClick={() => sendFromKeyboard({ type: 'presentation.next' })}
              title="Next slide (Space, → or Page Down)"
            >
              <Icon name="next" size={22} />
            </button>
          </div>
          <PanicBar state={state} send={send} />
          <div className="next-preview" aria-label="Coming next">
            <span className="next-label">
              Next{next?.itemTitle ? ` · ${next.itemTitle}` : ''}
              {next ? ` · ${next.label}` : ''}
            </span>
            <span className="next-text">{next ? next.text : '—'}</span>
          </div>
          <RightTabs
            screens={
              <>
                <OutputsPanel />
                <footer className="footer">
                  <button className="link-button" onClick={() => void copyDiagnostics()}>
                    {copied ? 'Copied to clipboard' : 'Copy diagnostics'}
                  </button>
                </footer>
              </>
            }
            backups={isBenchmark ? <BenchmarkPanel /> : <BackupsPanel />}
            backupsLabel={isBenchmark ? 'Benchmark' : 'Backups'}
          />
        </aside>
      </main>
      <StatusBar />
      {newSongOpen && (
        <NewSongDialog
          onClose={() => setNewSongOpen(false)}
          onCreate={(title, lyrics) => void createSong(title, lyrics)}
        />
      )}
    </div>
  );
}
