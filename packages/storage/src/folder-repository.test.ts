import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFolder, createPlaylist, touchEntity } from '@churchslide/core';
import { openDatabase, type Database } from './database';
import { FolderRepository } from './folder-repository';
import { runMigrations } from './migrate';
import { MIGRATIONS } from './migrations';
import { PlaylistRepository } from './playlist-repository';

let dir: string;
let db: Database;
let folders: FolderRepository;
const now = new Date('2026-12-21T08:00:00Z');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cs-folders-'));
  db = openDatabase(join(dir, 'library.db'));
  runMigrations(db, MIGRATIONS);
  folders = new FolderRepository(db);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('FolderRepository', () => {
  it('saves, renames, lists and deletes folders', () => {
    const sunday = createFolder('Sunday', now);
    const child = createFolder('2026', now, sunday.id);
    folders.save(sunday);
    folders.save(child);
    expect(folders.get(child.id)).toEqual(child);
    folders.save({ ...touchEntity(sunday, now), name: 'Sunday services' });
    expect(folders.list().map((f) => f.name)).toEqual(['2026', 'Sunday services']);
    expect(folders.delete(child.id, now)).toBe(true);
    expect(folders.list().map((f) => f.name)).toEqual(['Sunday services']);
    expect(folders.get(child.id)).toBeNull();
  });

  it('keeps the folder of a service', () => {
    const folder = createFolder('Christmas', now);
    folders.save(folder);
    const playlists = new PlaylistRepository(db);
    const service = createPlaylist('Carols', now, undefined, folder.id);
    playlists.save(service);
    expect(playlists.get(service.id)?.folderId).toBe(folder.id);
    expect(playlists.list()[0]?.folderId).toBe(folder.id);
  });
});
