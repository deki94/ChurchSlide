import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newEntityBase, type MediaAsset } from '@churchslide/core';
import { openDatabase, type Database } from './database';
import { runMigrations } from './migrate';
import { MIGRATIONS } from './migrations';
import { MediaRepository } from './media-repository';

let dir: string;
let db: Database;
let media: MediaRepository;
const now = new Date('2026-12-20T10:00:00Z');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cs-media-'));
  db = openDatabase(join(dir, 'library.db'));
  runMigrations(db, MIGRATIONS);
  media = new MediaRepository(db);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const asset = (fileName: string, kind: 'image' | 'video', sha: string): MediaAsset => ({
  ...newEntityBase(now),
  kind,
  fileName,
  storedName: `${sha}.${kind === 'image' ? 'jpg' : 'mp4'}`,
  sha256: sha,
  sizeBytes: 100,
  status: 'pending',
});

describe('MediaRepository', () => {
  it('saves, finds by content hash, lists by kind and name', () => {
    const shaA = 'a'.repeat(64);
    const shaB = 'b'.repeat(64);
    media.save(asset('Worship loop.mp4', 'video', shaA));
    media.save(asset('Ábel.jpg', 'image', shaB));
    media.save(asset('Announcements.jpg', 'image', 'c'.repeat(64)));
    expect(media.findBySha256(shaA)?.fileName).toBe('Worship loop.mp4');
    expect(media.list('image').map((m) => m.fileName)).toEqual(['Ábel.jpg', 'Announcements.jpg']);
    expect(media.list()).toHaveLength(3);
  });

  it('deleted assets are hidden, and their file is free once nobody uses it', () => {
    const sha = 'd'.repeat(64);
    const first = asset('one.jpg', 'image', sha);
    const second = asset('two.jpg', 'image', sha);
    media.save(first);
    media.save(second);
    expect(media.delete(first.id, now)?.id).toBe(first.id);
    expect(media.get(first.id)).toBeNull();
    expect(media.isFileUsed(first.storedName, first.id)).toBe(true);
    media.delete(second.id, now);
    expect(media.isFileUsed(first.storedName, first.id)).toBe(false);
    expect(media.findBySha256(sha)).toBeNull();
  });
});
