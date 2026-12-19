import { useCallback, useEffect, useRef, useState } from 'react';
import type { Playlist, PlaylistSummary } from '@churchslide/core';

const LAST_KEY = 'churchslide.lastPlaylistId';

export interface PlaylistApi {
  summaries: PlaylistSummary[];
  playlist: Playlist | null;
  error: string | null;
  open: (id: string) => void;
  create: (name: string, date: string | null) => void;
  /** Applies a change and saves it (R-REL-2: no unsaved state). */
  change: (update: (playlist: Playlist) => Playlist) => void;
  remove: () => void;
}

/** The open service order, autosaved; remembers the last one between starts. */
export function usePlaylist(): PlaylistApi {
  const [summaries, setSummaries] = useState<PlaylistSummary[]>([]);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<Playlist | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const refreshList = useCallback(() => {
    void window.churchslide.playlists.list().then(setSummaries);
  }, []);

  const show = useCallback((next: Playlist | null) => {
    latest.current = next;
    setPlaylist(next);
    if (next) localStorage.setItem(LAST_KEY, next.id);
  }, []);

  const open = useCallback(
    (id: string) => {
      void window.churchslide.playlists.get(id).then((loaded) => {
        if (loaded) show(loaded);
      });
    },
    [show],
  );

  useEffect(() => {
    let active = true;
    void window.churchslide.playlists.list().then((list) => {
      if (!active) return;
      setSummaries(list);
      const last = localStorage.getItem(LAST_KEY);
      const id = list.find((summary) => summary.id === last)?.id ?? list[0]?.id;
      if (id) {
        void window.churchslide.playlists.get(id).then((loaded) => {
          if (active && loaded) show(loaded);
        });
      }
    });
    return () => {
      active = false;
    };
  }, [show]);

  const create = useCallback(
    (name: string, date: string | null) => {
      void window.churchslide.playlists.create(name, date).then((result) => {
        if (result.ok) {
          show(result.playlist);
          refreshList();
        } else {
          setError(result.error);
        }
      });
    },
    [show, refreshList],
  );

  const change = useCallback(
    (update: (playlist: Playlist) => Playlist) => {
      if (!latest.current) return;
      const next = update(latest.current);
      latest.current = next;
      setPlaylist(next);
      // Saves run one after another, each with the newest content and rev.
      queue.current = queue.current.then(async () => {
        const current = latest.current;
        if (!current) return;
        const result = await window.churchslide.playlists.save(current);
        if (result.ok) {
          setError(null);
          if (latest.current?.id === current.id) {
            latest.current = { ...latest.current, rev: result.playlist.rev };
            setPlaylist(latest.current);
          }
          refreshList();
        } else {
          setError(result.error);
          if (result.conflict) open(current.id);
        }
      });
    },
    [open, refreshList],
  );

  const remove = useCallback(() => {
    const current = latest.current;
    if (!current) return;
    void window.churchslide.playlists.delete(current.id).then(() => {
      show(null);
      localStorage.removeItem(LAST_KEY);
      refreshList();
    });
  }, [show, refreshList]);

  return { summaries, playlist, error, open, create, change, remove };
}
