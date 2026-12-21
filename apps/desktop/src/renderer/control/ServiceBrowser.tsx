import { useMemo, useRef, useState, type DragEvent, type MouseEvent } from 'react';
import {
  buildServiceTree,
  canMoveFolder,
  countServices,
  type FolderNode,
  type PlaylistSummary,
} from '@churchslide/core';
import { Icon } from './Icon';
import { RowMenu, type MenuAction } from './RowMenu';
import type { PlaylistApi } from './use-playlist';

const OPEN_KEY = 'churchslide.openFolders';

interface ServiceBrowserProps {
  api: PlaylistApi;
  /** Called when a service is opened (its id) or created (null). */
  onOpened: (id: string | null) => void;
}

type Dragged = { kind: 'folder' | 'service'; id: string };

function loadOpenFolders(): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Name for a new service: the day it is made, e.g. "Mon 21 Dec 2026" (easy to rename). */
export function newServiceName(now = new Date()): string {
  return now.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** All services, organised in folders (left column when no service is open). */
export function ServiceBrowser({ api, onOpened }: ServiceBrowserProps) {
  const tree = useMemo(
    () => buildServiceTree(api.folders, api.summaries),
    [api.folders, api.summaries],
  );
  const [openFolders, setOpenFolders] = useState(loadOpenFolders);
  // Start in the folder of the open service, so "New service" lands next to it.
  const [selectedFolder, setSelectedFolder] = useState<string | null>(
    () => api.playlist?.folderId ?? null,
  );
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const setOpen = (id: string, open: boolean) => {
    setOpenFolders((current) => {
      const next = new Set(current);
      if (open) next.add(id);
      else next.delete(id);
      localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
      return next;
    });
  };

  const folderExists = selectedFolder && api.folders.some((f) => f.id === selectedFolder);
  const target = folderExists ? selectedFolder : null;

  const newService = (folderId: string | null) => {
    if (folderId) setOpen(folderId, true);
    onOpened(null);
    api.create(newServiceName(), folderId);
  };

  const newFolder = async (parentId: string | null) => {
    const id = await api.createFolder('New folder', parentId);
    if (!id) return;
    if (parentId) setOpen(parentId, true);
    setSelectedFolder(id);
    setRenaming(id);
  };

  const openService = (id: string) => {
    onOpened(id);
    api.open(id);
  };

  /** "Move to" choices: top level plus every folder, indented. */
  const moveTargets = (move: (folderId: string | null) => void, skip?: (id: string) => boolean) => {
    const actions: MenuAction[] = [{ label: 'Top level', icon: 'service', run: () => move(null) }];
    const walk = (nodes: FolderNode[], depth: number) => {
      for (const node of nodes) {
        const id = node.folder.id;
        actions.push({
          label: node.folder.name,
          icon: 'folder',
          depth,
          disabled: skip?.(id) ?? false,
          run: () => move(id),
        });
        walk(node.folders, depth + 1);
      }
    };
    walk(tree.folders, 1);
    return actions;
  };

  const drop = (event: DragEvent, folderId: string | null) => {
    event.preventDefault();
    event.stopPropagation();
    setDropTarget(null);
    if (!dragged) return;
    if (dragged.kind === 'service') api.moveService(dragged.id, folderId);
    else if (dragged.id !== folderId && canMoveFolder(api.folders, dragged.id, folderId)) {
      api.moveFolder(dragged.id, folderId);
    }
    if (folderId) setOpen(folderId, true);
    setDragged(null);
  };

  const dropProps = (folderId: string | null, key: string) => ({
    onDragOver: (event: DragEvent) => {
      if (!dragged) return;
      event.preventDefault();
      event.stopPropagation();
      setDropTarget(key);
    },
    onDragLeave: () => setDropTarget((current) => (current === key ? null : current)),
    onDrop: (event: DragEvent) => drop(event, folderId),
  });

  const contextMenu = (id: string) => (event: MouseEvent) => {
    event.preventDefault();
    setMenuFor(id);
  };

  const serviceRow = (service: PlaylistSummary, depth: number) => {
    const isOpen = api.playlist?.id === service.id;
    return (
      <li key={service.id} role="none">
        <div
          className={`tree-row service-row${isOpen ? ' current' : ''}`}
          style={{ paddingLeft: 8 + depth * 16 }}
          draggable
          onDragStart={() => setDragged({ kind: 'service', id: service.id })}
          onDragEnd={() => setDragged(null)}
          onContextMenu={contextMenu(service.id)}
        >
          <button
            className="tree-label"
            role="treeitem"
            aria-current={isOpen || undefined}
            onClick={() => openService(service.id)}
          >
            <Icon name="service" size={16} />
            <span className="tree-name">{service.name}</span>
            <span className="tree-count">{service.itemCount}</span>
          </button>
          <RowMenu
            label={`More for ${service.name}`}
            open={menuFor === service.id}
            onOpenChange={(open) => setMenuFor(open ? service.id : null)}
            sections={[
              { actions: [{ label: 'Open', icon: 'service', run: () => openService(service.id) }] },
              {
                title: 'Move to',
                actions: moveTargets(
                  (folderId) => api.moveService(service.id, folderId),
                  (id) => id === service.folderId,
                ),
              },
              {
                actions: [
                  {
                    label: 'Delete service',
                    icon: 'trash',
                    danger: true,
                    confirm: 'Click again to delete',
                    run: () => api.removeService(service.id),
                  },
                ],
              },
            ]}
          />
        </div>
      </li>
    );
  };

  const folderRow = (node: FolderNode, depth: number) => {
    const { folder } = node;
    const open = openFolders.has(folder.id);
    const count = countServices(node);
    return (
      <li key={folder.id} role="none">
        <div
          className={[
            'tree-row',
            'folder-row',
            selectedFolder === folder.id ? 'selected' : '',
            dropTarget === folder.id ? 'drop-target' : '',
          ].join(' ')}
          style={{ paddingLeft: 8 + depth * 16 }}
          draggable={renaming !== folder.id}
          onDragStart={() => setDragged({ kind: 'folder', id: folder.id })}
          onDragEnd={() => setDragged(null)}
          onContextMenu={contextMenu(folder.id)}
          {...dropProps(folder.id, folder.id)}
        >
          {renaming === folder.id ? (
            <RenameField
              initial={folder.name}
              onDone={(name) => {
                setRenaming(null);
                if (name && name !== folder.name) api.renameFolder(folder.id, name);
              }}
            />
          ) : (
            <button
              className="tree-label"
              role="treeitem"
              aria-expanded={open}
              onClick={() => {
                setSelectedFolder(folder.id);
                setOpen(folder.id, !open);
              }}
              onDoubleClick={() => setRenaming(folder.id)}
            >
              <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} />
              <Icon name="folder" size={16} />
              <span className="tree-name">{folder.name}</span>
              <span className="tree-count">{count}</span>
            </button>
          )}
          <RowMenu
            label={`More for ${folder.name}`}
            open={menuFor === folder.id}
            onOpenChange={(value) => setMenuFor(value ? folder.id : null)}
            sections={[
              {
                actions: [
                  { label: 'New service here', icon: 'plus', run: () => newService(folder.id) },
                  {
                    label: 'New folder here',
                    icon: 'folder',
                    run: () => void newFolder(folder.id),
                  },
                  { label: 'Rename', icon: 'rename', run: () => setRenaming(folder.id) },
                ],
              },
              {
                title: 'Move to',
                actions: moveTargets(
                  (parentId) => api.moveFolder(folder.id, parentId),
                  (id) => id === folder.parentId || !canMoveFolder(api.folders, folder.id, id),
                ),
              },
              {
                actions: [
                  {
                    label: 'Delete folder',
                    icon: 'trash',
                    danger: true,
                    disabled: node.folders.length > 0 || node.services.length > 0,
                    confirm: 'Click again to delete',
                    run: () => api.removeFolder(folder.id),
                  },
                ],
              },
            ]}
          />
        </div>
        {open && (node.folders.length > 0 || node.services.length > 0) && (
          <ul role="group" className="tree">
            {node.folders.map((child) => folderRow(child, depth + 1))}
            {node.services.map((service) => serviceRow(service, depth + 1))}
          </ul>
        )}
        {open && node.folders.length === 0 && node.services.length === 0 && (
          <p className="tree-empty muted small" style={{ paddingLeft: 40 + depth * 16 }}>
            Empty folder
          </p>
        )}
      </li>
    );
  };

  const empty = tree.folders.length === 0 && tree.services.length === 0;

  return (
    <div className="service-browser">
      <div className="panel-header">
        <h2>Services</h2>
      </div>
      <div
        className={`tree-scroll${dropTarget === 'root' ? ' drop-target' : ''}`}
        {...dropProps(null, 'root')}
        onClick={(event) => {
          if (event.target === event.currentTarget) setSelectedFolder(null);
        }}
      >
        {empty ? (
          <p className="muted small tree-hint">
            No services yet. Press “New service”, or make folders to keep them tidy, for example
            “Sunday services” or “Christmas”.
          </p>
        ) : (
          <ul className="tree" role="tree" aria-label="All services">
            {tree.folders.map((node) => folderRow(node, 0))}
            {tree.services.map((service) => serviceRow(service, 0))}
          </ul>
        )}
      </div>
      <div className="panel-footer">
        <button className="primary" onClick={() => newService(target)}>
          <Icon name="plus" size={16} />
          New service
        </button>
        <button onClick={() => void newFolder(target)}>
          <Icon name="folder" size={16} />
          New folder
        </button>
      </div>
      {api.error && <p className="error small">{api.error}</p>}
    </div>
  );
}

function RenameField({ initial, onDone }: { initial: string; onDone: (name: string) => void }) {
  const [value, setValue] = useState(initial);
  const done = useRef(false);
  const finish = (name: string) => {
    if (done.current) return;
    done.current = true;
    onDone(name);
  };
  return (
    <input
      className="rename-field"
      aria-label="Folder name"
      autoFocus
      value={value}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(value.trim())}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish(value.trim());
        if (event.key === 'Escape') finish(initial);
      }}
    />
  );
}
