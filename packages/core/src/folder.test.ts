import { describe, expect, it } from 'vitest';
import { buildServiceTree, canMoveFolder, countServices, createFolder } from './folder';
import { createPlaylist, playlistSummary } from './playlist';

const now = new Date('2026-12-21T08:00:00Z');

function service(name: string, folderId?: string) {
  return playlistSummary(createPlaylist(name, now, undefined, folderId));
}

describe('service folders', () => {
  it('puts folders first (A–Z) and services into their folders', () => {
    const christmas = createFolder('Christmas', now);
    const sunday = createFolder('Sunday services', now);
    const y2026 = createFolder('2026', now, sunday.id);
    const tree = buildServiceTree(
      [sunday, christmas, y2026],
      [service('Loose'), service('Dec 21', y2026.id), service('Carols', christmas.id)],
    );
    expect(tree.folders.map((node) => node.folder.name)).toEqual(['Christmas', 'Sunday services']);
    expect(tree.services.map((s) => s.name)).toEqual(['Loose']);
    const sundayNode = tree.folders[1];
    expect(sundayNode?.folders[0]?.folder.name).toBe('2026');
    expect(sundayNode?.folders[0]?.services.map((s) => s.name)).toEqual(['Dec 21']);
    expect(sundayNode && countServices(sundayNode)).toBe(1);
  });

  it('never hides services whose folder is missing or folders in a loop', () => {
    const a = createFolder('A', now);
    const b = { ...createFolder('B', now), parentId: a.id };
    const looped = { ...a, parentId: b.id };
    const tree = buildServiceTree([looped, b], [service('Orphan', 'gone')]);
    expect(tree.services.map((s) => s.name)).toEqual(['Orphan']);
    expect(tree.folders.map((node) => node.folder.name).sort()).toEqual(['A', 'B']);
  });

  it('refuses to move a folder into itself or its own subfolder', () => {
    const parent = createFolder('Parent', now);
    const child = createFolder('Child', now, parent.id);
    const other = createFolder('Other', now);
    const all = [parent, child, other];
    expect(canMoveFolder(all, parent.id, parent.id)).toBe(false);
    expect(canMoveFolder(all, parent.id, child.id)).toBe(false);
    expect(canMoveFolder(all, parent.id, other.id)).toBe(true);
    expect(canMoveFolder(all, child.id, null)).toBe(true);
  });

  it('keeps old services without a folder valid', () => {
    const old = createPlaylist('Old', now, '2026-12-20');
    expect(old.folderId).toBeUndefined();
    expect(playlistSummary(old).folderId).toBeNull();
  });
});
