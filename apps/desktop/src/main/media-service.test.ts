import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  MediaRepository,
  MIGRATIONS,
  openDatabase,
  runMigrations,
  type Database,
} from '@churchslide/storage';
import type { Logger } from './logger';
import { MediaService, mediaKindForPath } from './media-service';

const logger: Logger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  tail: () => [],
  filePath: '',
} as unknown as Logger;

let dir: string;
let db: Database;
let service: MediaService;
const now = new Date('2026-12-20T10:00:00Z');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cs-media-service-'));
  db = openDatabase(join(dir, 'library.db'));
  runMigrations(db, MIGRATIONS);
  const repository = new MediaRepository(db);
  service = new MediaService(dir, () => repository, logger);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function source(name: string, content: string): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

describe('MediaService', () => {
  it('knows images and videos by extension', () => {
    expect(mediaKindForPath('C:\\a\\Loop.MP4')).toBe('video');
    expect(mediaKindForPath('slide.png')).toBe('image');
    expect(mediaKindForPath('notes.txt')).toBeNull();
  });

  it('copies files into the media folder by content hash and skips duplicates', async () => {
    const a = source('Welcome.jpg', 'picture-bytes');
    const copy = source('Welcome copy.jpg', 'picture-bytes');
    const bad = source('readme.txt', 'x');
    const result = await service.importFiles([a, copy, bad], now);
    expect(result.imported.map((m) => m.fileName)).toEqual(['Welcome.jpg']);
    expect(result.existing.map((m) => m.fileName)).toEqual(['Welcome.jpg']);
    expect(result.failed).toEqual([
      { fileName: 'readme.txt', error: 'This file type is not supported.' },
    ]);
    const files = readdirSync(service.mediaDir);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^[0-9a-f]{64}\.jpg$/);
    const asset = result.imported[0];
    expect(asset && service.pathFor(asset.id)).toBe(join(service.mediaDir, files[0] ?? ''));
  });

  it('the original file can be deleted afterwards; a lost copy is flagged missing', async () => {
    const original = source('Loop.mp4', 'video-bytes');
    const { imported } = await service.importFiles([original], now);
    rmSync(original);
    expect(service.list()[0]?.status).toBe('pending');
    rmSync(join(service.mediaDir, imported[0]?.storedName ?? ''));
    expect(service.list()[0]?.status).toBe('missing');
  });

  it('stores probe results and a thumbnail; failed probes mark the file unsupported', async () => {
    const { imported } = await service.importFiles(
      [source('Loop.mp4', 'v1'), source('Broken.mp4', 'v2')],
      now,
    );
    const [loop, broken] = imported;
    if (!loop || !broken) throw new Error();
    const jpeg = `data:image/jpeg;base64,${Buffer.from('jpeg').toString('base64')}`;
    const ok = await service.applyProbe(
      loop.id,
      { ok: true, width: 1920, height: 1080, durationMs: 12000, thumbnail: jpeg },
      now,
    );
    expect(ok).toMatchObject({ status: 'ok', width: 1920, durationMs: 12000, rev: 2 });
    expect(service.thumbnailPathFor(loop.id)).toBe(join(service.thumbDir, `${loop.id}.jpg`));
    const failed = await service.applyProbe(broken.id, { ok: false, error: 'decode error' }, now);
    expect(failed?.status).toBe('unsupported');
  });

  it('removing deletes the stored file only when nothing else uses it', async () => {
    const { imported } = await service.importFiles([source('a.png', 'same')], now);
    const asset = imported[0];
    if (!asset) throw new Error();
    expect(service.remove(asset.id, now)).toBe(true);
    expect(readdirSync(service.mediaDir)).toEqual([]);
    expect(service.list()).toEqual([]);
  });
});
