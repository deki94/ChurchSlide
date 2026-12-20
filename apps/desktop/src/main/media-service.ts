import { createHash } from 'node:crypto';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { stat, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import {
  newEntityBase,
  touchEntity,
  type MediaAsset,
  type MediaKind,
  type MediaProbe,
} from '@churchslide/core';
import type { MediaRepository } from '@churchslide/storage';
import { SUPPORTED_IMAGE_EXTENSIONS, SUPPORTED_VIDEO_EXTENSIONS } from './http-range';
import type { Logger } from './logger';

export function mediaKindForPath(path: string): MediaKind | null {
  const extension = extname(path).slice(1).toLowerCase();
  if (SUPPORTED_IMAGE_EXTENSIONS.includes(extension)) return 'image';
  if (SUPPORTED_VIDEO_EXTENSIONS.includes(extension)) return 'video';
  return null;
}

export interface ImportResult {
  imported: MediaAsset[];
  /** Files that were already in the library (same content). */
  existing: MediaAsset[];
  /** File name → reason. */
  failed: { fileName: string; error: string }[];
}

/**
 * Media library on disk (R-MEDIA-2): files are copied into `media/` named by content hash,
 * so a moved or deleted original never breaks a service. Copying and hashing stream in
 * chunks (the event loop stays free); decoding happens only in renderer windows.
 */
export class MediaService {
  readonly mediaDir: string;
  readonly thumbDir: string;

  constructor(
    dataDir: string,
    private readonly repository: () => MediaRepository | null,
    private readonly logger: Logger,
  ) {
    this.mediaDir = join(dataDir, 'media');
    this.thumbDir = join(dataDir, 'thumbnails');
  }

  pathFor(mediaId: string): string | null {
    const asset = this.repository()?.get(mediaId);
    return asset ? join(this.mediaDir, asset.storedName) : null;
  }

  thumbnailPathFor(mediaId: string): string | null {
    const asset = this.repository()?.get(mediaId);
    if (!asset) return null;
    if (asset.kind === 'image') return join(this.mediaDir, asset.storedName);
    const path = join(this.thumbDir, `${asset.id}.jpg`);
    return existsSync(path) ? path : null;
  }

  /** All assets; files that disappeared from the media folder are flagged as missing. */
  list(): MediaAsset[] {
    return (this.repository()?.list() ?? []).map((asset) =>
      existsSync(join(this.mediaDir, asset.storedName)) ? asset : { ...asset, status: 'missing' },
    );
  }

  async importFiles(paths: readonly string[], now: Date): Promise<ImportResult> {
    const repository = this.repository();
    const result: ImportResult = { imported: [], existing: [], failed: [] };
    if (!repository) {
      result.failed = paths.map((path) => ({
        fileName: basename(path),
        error: 'The library is not available.',
      }));
      return result;
    }
    mkdirSync(this.mediaDir, { recursive: true });
    for (const path of paths) {
      const fileName = basename(path);
      const kind = mediaKindForPath(path);
      if (!kind) {
        result.failed.push({ fileName, error: 'This file type is not supported.' });
        continue;
      }
      const partial = join(
        this.mediaDir,
        `import-${Date.now()}-${Math.random().toString(36).slice(2)}.partial`,
      );
      try {
        const sizeBytes = (await stat(path)).size;
        const hash = createHash('sha256');
        await pipeline(
          createReadStream(path),
          new Transform({
            transform(chunk: Buffer, _encoding, callback) {
              hash.update(chunk);
              callback(null, chunk);
            },
          }),
          createWriteStream(partial),
        );
        const sha256 = hash.digest('hex');
        const existing = repository.findBySha256(sha256);
        if (existing) {
          rmSync(partial, { force: true });
          result.existing.push(existing);
          continue;
        }
        const storedName = `${sha256}${extname(path).toLowerCase()}`;
        const storedPath = join(this.mediaDir, storedName);
        if (existsSync(storedPath)) rmSync(partial, { force: true });
        else renameSync(partial, storedPath);
        const asset: MediaAsset = {
          ...newEntityBase(now),
          kind,
          fileName,
          storedName,
          sha256,
          sizeBytes,
          status: 'pending',
        };
        repository.save(asset);
        result.imported.push(asset);
        this.logger.info('media', 'imported', { id: asset.id, fileName, sizeBytes });
      } catch (error) {
        rmSync(partial, { force: true });
        this.logger.warn('media', `import failed: ${fileName}`, error);
        result.failed.push({ fileName, error: 'The file could not be copied.' });
      }
    }
    return result;
  }

  /** Stores what the control window found out by loading the file (size, duration, preview). */
  async applyProbe(mediaId: string, probe: MediaProbe, now: Date): Promise<MediaAsset | null> {
    const repository = this.repository();
    const asset = repository?.get(mediaId);
    if (!repository || !asset) return null;
    let next: MediaAsset;
    if (probe.ok) {
      next = touchEntity(
        {
          ...asset,
          status: 'ok',
          width: probe.width,
          height: probe.height,
          ...(probe.durationMs !== undefined ? { durationMs: probe.durationMs } : {}),
        },
        now,
      );
      if (probe.thumbnail) {
        mkdirSync(this.thumbDir, { recursive: true });
        const data = Buffer.from(probe.thumbnail.slice(probe.thumbnail.indexOf(',') + 1), 'base64');
        await writeFile(join(this.thumbDir, `${asset.id}.jpg`), data);
      }
    } else {
      next = touchEntity({ ...asset, status: 'unsupported' }, now);
      this.logger.warn('media', `cannot be shown: ${asset.fileName}`, { error: probe.error });
    }
    repository.save(next);
    return next;
  }

  /** Removes from the library; the stored file is deleted when no other item uses it. */
  remove(mediaId: string, now: Date): boolean {
    const repository = this.repository();
    const asset = repository?.delete(mediaId, now);
    if (!repository || !asset) return false;
    if (!repository.isFileUsed(asset.storedName, asset.id)) {
      rmSync(join(this.mediaDir, asset.storedName), { force: true });
    }
    rmSync(join(this.thumbDir, `${asset.id}.jpg`), { force: true });
    return true;
  }
}
