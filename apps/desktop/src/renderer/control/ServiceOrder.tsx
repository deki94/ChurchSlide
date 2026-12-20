import { useEffect, useState, type DragEvent } from 'react';
import {
  addItem,
  duplicateItem,
  moveItem,
  mediaTitle,
  removeItem,
  updateItem,
  type PlaylistItem,
} from '@churchslide/core';
import type { ThemesSnapshot } from '../../shared/ipc';
import type { Selection } from './LibraryPanel';
import type { PlaylistApi } from './use-playlist';
import { NewTextDialog } from './NewTextDialog';

interface ServiceOrderProps {
  api: PlaylistApi;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  themes: ThemesSnapshot;
  /** Song id → title. */
  songTitles: ReadonlyMap<string, string>;
  /** Media file names, for media items. */
  mediaNames: ReadonlyMap<string, string>;
  /** Item currently live (highlighted). */
  liveItemId: string | null;
}

function itemTitle(
  item: PlaylistItem,
  songTitles: ReadonlyMap<string, string>,
  mediaNames: ReadonlyMap<string, string>,
): string {
  switch (item.kind) {
    case 'song':
      return songTitles.get(item.songId) ?? 'Missing song';
    case 'header':
    case 'slides':
      return item.title;
    case 'scripture':
      return 'Scripture';
    case 'media': {
      const name = mediaNames.get(item.mediaId);
      return name ? `Video · ${mediaTitle(name)}` : 'Missing video';
    }
    case 'countdown':
      return item.label ?? 'Countdown';
  }
}

function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Service order (left column, top): choose, create and arrange the items of a service. */
export function ServiceOrder({
  api,
  selection,
  onSelect,
  themes,
  songTitles,
  mediaNames,
  liveItemId,
}: ServiceOrderProps) {
  const { playlist, summaries } = api;
  const [dragId, setDragId] = useState<string | null>(null);
  const [newHeader, setNewHeader] = useState('');
  const [addingText, setAddingText] = useState(false);
  const [name, setName] = useState(playlist?.name ?? '');
  const selectedItemId =
    selection.kind === 'song' || selection.kind === 'media' || selection.kind === 'announcement'
      ? (selection.itemId ?? null)
      : null;

  // Follow the playlist name when another playlist is opened.
  const [nameFor, setNameFor] = useState(playlist?.id ?? null);
  if ((playlist?.id ?? null) !== nameFor) {
    setNameFor(playlist?.id ?? null);
    setName(playlist?.name ?? '');
  }

  useEffect(() => {
    if (!playlist || name.trim() === '' || name === playlist.name) return;
    const timer = setTimeout(() => api.change((p) => ({ ...p, name: name.trim() })), 500);
    return () => clearTimeout(timer);
  }, [name, playlist, api]);

  const select = (item: PlaylistItem) => {
    if (item.kind === 'song') onSelect({ kind: 'song', id: item.songId, itemId: item.id });
    if (item.kind === 'media') onSelect({ kind: 'media', itemId: item.id });
    if (item.kind === 'slides') onSelect({ kind: 'announcement', itemId: item.id });
  };

  const onDrop = (event: DragEvent, targetIndex: number) => {
    event.preventDefault();
    if (dragId) api.change((p) => moveItem(p, dragId, targetIndex));
    setDragId(null);
  };

  return (
    <div className="service-order">
      <div className="section-header">
        <h2>Service order</h2>
        <button className="small-button" onClick={() => api.create('Sunday service', today())}>
          New
        </button>
      </div>
      {summaries.length > 0 && (
        <select
          aria-label="Open service"
          value={playlist?.id ?? ''}
          onChange={(event) => api.open(event.target.value)}
        >
          {!playlist && <option value="">Choose a service…</option>}
          {summaries.map((summary) => (
            <option key={summary.id} value={summary.id}>
              {summary.date ? `${summary.date} · ` : ''}
              {summary.name}
            </option>
          ))}
        </select>
      )}
      {!playlist ? (
        <p className="muted small">Press “New” to plan a service.</p>
      ) : (
        <>
          <div className="playlist-meta">
            <input
              aria-label="Service name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              type="date"
              aria-label="Service date"
              value={playlist.date ?? ''}
              onChange={(event) => {
                const date = event.target.value;
                api.change(({ date: _previous, ...rest }) => (date ? { ...rest, date } : rest));
              }}
            />
          </div>
          <ol className="playlist-items" aria-label="Service items">
            {playlist.items.map((item, index) => {
              const selected = item.id === selectedItemId;
              const classes = [
                'playlist-item',
                item.kind,
                selected ? 'selected' : '',
                item.id === liveItemId ? 'live' : '',
                item.id === dragId ? 'dragging' : '',
              ].join(' ');
              return (
                <li
                  key={item.id}
                  className={classes}
                  draggable
                  onDragStart={(event) => {
                    setDragId(item.id);
                    event.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => setDragId(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => onDrop(event, index)}
                >
                  <button className="playlist-item-button" onClick={() => select(item)}>
                    {item.id === liveItemId && <span className="live-marker">▶</span>}
                    <span>{itemTitle(item, songTitles, mediaNames)}</span>
                  </button>
                  {selected && (
                    <div className="playlist-item-tools">
                      {item.kind !== 'media' && (
                        <select
                          aria-label="Item theme"
                          value={item.themeId ?? ''}
                          onChange={(event) => {
                            const themeId = event.target.value;
                            api.change((p) =>
                              updateItem(p, item.id, ({ themeId: _previous, ...rest }) =>
                                themeId ? { ...rest, themeId } : rest,
                              ),
                            );
                          }}
                        >
                          <option value="">
                            {item.kind === 'song' ? "Song's theme" : 'Default theme'}
                          </option>
                          {themes.themes.map((theme) => (
                            <option key={theme.id} value={theme.id}>
                              {theme.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        className="small-button"
                        disabled={index === 0}
                        aria-label="Move up"
                        onClick={() => api.change((p) => moveItem(p, item.id, index - 1))}
                      >
                        ↑
                      </button>
                      <button
                        className="small-button"
                        disabled={index === playlist.items.length - 1}
                        aria-label="Move down"
                        onClick={() => api.change((p) => moveItem(p, item.id, index + 1))}
                      >
                        ↓
                      </button>
                      <button
                        className="small-button"
                        onClick={() => api.change((p) => duplicateItem(p, item.id))}
                      >
                        Duplicate
                      </button>
                      <button
                        className="small-button danger-text"
                        onClick={() => api.change((p) => removeItem(p, item.id))}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                  {item.kind === 'header' && !selected && (
                    <button
                      className="small-button header-remove"
                      aria-label={`Remove ${item.title}`}
                      onClick={() => api.change((p) => removeItem(p, item.id))}
                    >
                      ×
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          {playlist.items.length === 0 && (
            <p className="muted small">
              Add songs and videos with “+” in the library below, or “Add text”.
            </p>
          )}
          <form
            className="add-header"
            onSubmit={(event) => {
              event.preventDefault();
              const title = newHeader.trim();
              if (!title) return;
              api.change((p) => addItem(p, { kind: 'header', title }));
              setNewHeader('');
            }}
          >
            <input
              aria-label="New section title"
              placeholder="Add a section, e.g. Worship"
              value={newHeader}
              onChange={(event) => setNewHeader(event.target.value)}
            />
          </form>
          <button className="small-button" onClick={() => setAddingText(true)}>
            Add text
          </button>
          {addingText && (
            <NewTextDialog
              onClose={() => setAddingText(false)}
              onCreate={(title, slides) => {
                setAddingText(false);
                let added: string | null = null;
                api.change((p) => {
                  const next = addItem(p, { kind: 'slides', title, slides });
                  added = next.items.at(-1)?.id ?? null;
                  return next;
                });
                if (added) onSelect({ kind: 'announcement', itemId: added });
              }}
            />
          )}
          {api.error && <p className="error small">{api.error}</p>}
        </>
      )}
    </div>
  );
}
