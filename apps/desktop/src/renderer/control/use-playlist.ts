import { useCallback, useEffect, useRef, useState } from 'react';
import type { Folder, Playlist, PlaylistSummary } from '@churchslide/core';

const LAST_KEY = 'churchslide.lastPlaylistId';

export interface PlaylistApi {
  summaries: PlaylistSummary[];
  folders: Folder[];
  playlist: Playlist | null;
  error: string | null;
  open: (id: string) => void;
  create: (name: string, folderId: string | null) => void;
  /** Applies a change and saves it (R-REL-2: no unsaved state). */
  change: (update: (playlist: Playlist) => Playlist) => void;
  /** Deletes a service (the open one is closed). */
  removeService: (id: string) => void;
  moveService: (id: string, folderId: string | null) => void;
  /** Resolves with the new folder's id (null when it failed). */
  createFolder: (name: string, parentId: string | null) => Promise<string | null>;
  renameFolder: (id: string, name: string) => void;
  moveFolder: (id: string, parentId: string | null) => void;
  removeFolder: (id: string) => void;
}

/** The open service order, autosaved; remembers the last one between starts. */
export function usePlaylist(): PlaylistApi {
  const [summaries, setSummaries] = useState<PlaylistSummary[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<Playlist | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const refreshList = useCallback(() => {
    void window.churchslide.playlists.list().then(setSummaries);
  }, []);

  const refreshFolders = useCallback(() => {
    void window.churchslide.folders.list().then(setFolders);
  }, []);

  const report = useCallback(
    (result: { ok: true } | { ok: false; error: string }) =>
      setError(result.ok ? null : result.error),
    [],
  );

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
    void window.churchslide.folders.list().then((list) => {
      if (active) setFolders(list);
    });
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
    (name: string, folderId: string | null) => {
      void window.churchslide.playlists.create(name, null, folderId).then((result) => {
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

  const removeService = useCallback(
    (id: string) => {
      void window.churchslide.playlists.delete(id).then((result) => {
        report(result);
        if (latest.current?.id === id) {
          show(null);
          localStorage.removeItem(LAST_KEY);
        }
        refreshList();
      });
    },
    [show, refreshList, report],
  );

  const moveService = useCallback(
    (id: string, folderId: string | null) => {
      if (latest.current?.id === id) {
        // The open service saves through the normal queue so its rev stays in step.
        change(({ folderId: _previous, ...rest }) => (folderId ? { ...rest, folderId } : rest));
        return;
      }
      void window.churchslide.playlists.move(id, folderId).then((result) => {
        report(result);
        refreshList();
      });
    },
    [change, refreshList, report],
  );

  const createFolder = useCallback(
    async (name: string, parentId: string | null) => {
      const result = await window.churchslide.folders.create(name, parentId);
      refreshFolders();
      if (!result.ok) {
        setError(result.error);
        return null;
      }
      return result.folder.id;
    },
    [refreshFolders],
  );

  const folderAction = useCallback(
    (action: Promise<{ ok: true } | { ok: false; error: string }>) => {
      void action.then((result) => {
        report(result);
        refreshFolders();
      });
    },
    [refreshFolders, report],
  );

  const renameFolder = useCallback(
    (id: string, name: string) => folderAction(window.churchslide.folders.rename(id, name)),
    [folderAction],
  );
  const moveFolder = useCallback(
    (id: string, parentId: string | null) =>
      folderAction(window.churchslide.folders.move(id, parentId)),
    [folderAction],
  );
  const removeFolder = useCallback(
    (id: string) => folderAction(window.churchslide.folders.delete(id)),
    [folderAction],
  );

  return {
    summaries,
    folders,
    playlist,
    error,
    open,
    create,
    change,
    removeService,
    moveService,
    createFolder,
    renameFolder,
    moveFolder,
    removeFolder,
  };
}
