import { useEffect, useState, type DragEvent } from 'react';
import {
  addItem,
  countdownTitle,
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
import { Icon, type IconName } from './Icon';
import { NewTextDialog } from './NewTextDialog';
import { ServiceBrowser } from './ServiceBrowser';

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
      return countdownTitle(item);
  }
}

const ITEM_ICONS: Record<PlaylistItem['kind'], IconName> = {
  song: 'song',
  media: 'video',
  slides: 'text',
  scripture: 'text',
  countdown: 'clock',
  header: 'section',
};

/**
 * Left column. Without an open service (or after "back") it lists all services in folders;
 * with one open it shows that service's items, like a project in FreeShow.
 */
export function ServiceOrder({
  api,
  selection,
  onSelect,
  themes,
  songTitles,
  mediaNames,
  liveItemId,
}: ServiceOrderProps) {
  const { playlist } = api;
  // The service list shows when nothing is open or after "back"; opening a service leaves it.
  const [browsing, setBrowsing] = useState(false);
  const [waiting, setWaiting] = useState<{ to: string } | { from: string | null } | null>(null);
  const [addingSection, setAddingSection] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [newHeader, setNewHeader] = useState('');
  const [addingText, setAddingText] = useState(false);
  const [name, setName] = useState(playlist?.name ?? '');
  const selectedItemId =
    selection.kind === 'song' ||
    selection.kind === 'media' ||
    selection.kind === 'announcement' ||
    selection.kind === 'countdown'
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
    if (item.kind === 'countdown') onSelect({ kind: 'countdown', itemId: item.id });
  };

  /** New countdown to the next full hour (e.g. 10:00), moving on when it ends. */
  const addCountdown = () => {
    const hour = (new Date().getHours() + 1) % 24;
    let added: string | null = null;
    api.change((p) => {
      const next = addItem(p, {
        kind: 'countdown',
        mode: 'untilTime',
        target: `${String(hour).padStart(2, '0')}:00`,
        onEnd: 'next',
      });
      added = next.items.at(-1)?.id ?? null;
      return next;
    });
    if (added) onSelect({ kind: 'countdown', itemId: added });
  };

  const onDrop = (event: DragEvent, targetIndex: number) => {
    event.preventDefault();
    if (dragId) api.change((p) => moveItem(p, dragId, targetIndex));
    setDragId(null);
  };

  // Leave the list once the service asked for has loaded (no flash of the previous one).
  if (
    waiting &&
    playlist &&
    ('to' in waiting ? playlist.id === waiting.to : playlist.id !== waiting.from)
  ) {
    setWaiting(null);
    setBrowsing(false);
  }

  if (browsing || !playlist) {
    return (
      <div className="service-order">
        <ServiceBrowser
          api={api}
          onOpened={(id) => {
            if (id && id === playlist?.id) setBrowsing(false);
            else setWaiting(id ? { to: id } : { from: playlist?.id ?? null });
          }}
        />
      </div>
    );
  }

  return (
    <div className="service-order">
      <div className="panel-header service-header">
        <button
          className="icon-button"
          aria-label="All services"
          title="All services"
          onClick={() => setBrowsing(true)}
        >
          <Icon name="back" />
        </button>
        <input
          className="service-name"
          aria-label="Service name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="service-scroll">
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
                  {item.kind !== 'header' && (
                    <span
                      className={item.id === liveItemId ? 'item-icon live-marker' : 'item-icon'}
                    >
                      <Icon
                        name={item.id === liveItemId ? 'play' : ITEM_ICONS[item.kind]}
                        size={16}
                      />
                    </span>
                  )}
                  <span className="item-title">{itemTitle(item, songTitles, mediaNames)}</span>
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
                      className="icon-button"
                      disabled={index === 0}
                      aria-label="Move up"
                      title="Move up"
                      onClick={() => api.change((p) => moveItem(p, item.id, index - 1))}
                    >
                      <Icon name="up" size={16} />
                    </button>
                    <button
                      className="icon-button"
                      disabled={index === playlist.items.length - 1}
                      aria-label="Move down"
                      title="Move down"
                      onClick={() => api.change((p) => moveItem(p, item.id, index + 1))}
                    >
                      <Icon name="down" size={16} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label="Duplicate"
                      title="Duplicate"
                      onClick={() => api.change((p) => duplicateItem(p, item.id))}
                    >
                      <Icon name="copy" size={16} />
                    </button>
                    <button
                      className="icon-button danger-text"
                      aria-label="Remove from service"
                      title="Remove from service"
                      onClick={() => api.change((p) => removeItem(p, item.id))}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                )}
                {item.kind === 'header' && !selected && (
                  <button
                    className="icon-button header-remove"
                    aria-label={`Remove ${item.title}`}
                    onClick={() => api.change((p) => removeItem(p, item.id))}
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
        {playlist.items.length === 0 && (
          <p className="muted small tree-hint">
            Add songs and videos with “+” in the library below, or “Text”.
          </p>
        )}
        {addingSection && (
          <form
            className="add-header"
            onSubmit={(event) => {
              event.preventDefault();
              const title = newHeader.trim();
              if (title) api.change((p) => addItem(p, { kind: 'header', title }));
              setNewHeader('');
              setAddingSection(false);
            }}
          >
            <input
              aria-label="New section title"
              placeholder="Section title, e.g. Worship"
              autoFocus
              value={newHeader}
              onChange={(event) => setNewHeader(event.target.value)}
              onBlur={() => {
                if (!newHeader.trim()) setAddingSection(false);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setAddingSection(false);
              }}
            />
          </form>
        )}
      </div>
      <div className="panel-footer">
        <button className="primary" aria-label="Add text" onClick={() => setAddingText(true)}>
          <Icon name="plus" size={16} />
          Text
        </button>
        <button aria-label="Add countdown" onClick={addCountdown}>
          <Icon name="clock" size={16} />
          Countdown
        </button>
        <button aria-label="Add section" onClick={() => setAddingSection(true)}>
          <Icon name="section" size={16} />
          Section
        </button>
      </div>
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
    </div>
  );
}
