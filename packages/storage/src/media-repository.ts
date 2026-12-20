import { foldText, MediaAssetSchema, type MediaAsset, type MediaKind } from '@churchslide/core';
import type { Database } from './database';

interface MediaRow extends Record<string, string | number | null> {
  data: string;
}

/** Media metadata in the library database (R-MEDIA-2). The files themselves are on disk. */
export class MediaRepository {
  constructor(private readonly db: Database) {}

  get(id: string): MediaAsset | null {
    const row = this.db.get<MediaRow>(
      'SELECT data FROM media WHERE id = ? AND deleted_at IS NULL',
      id,
    );
    return row ? this.parse(row) : null;
  }

  /** A live (not deleted) asset with the same content, to avoid importing a file twice. */
  findBySha256(sha256: string): MediaAsset | null {
    const row = this.db.get<MediaRow>(
      'SELECT data FROM media WHERE sha256 = ? AND deleted_at IS NULL LIMIT 1',
      sha256,
    );
    return row ? this.parse(row) : null;
  }

  /** Is any asset (also deleted ones) still using this stored file? */
  isFileUsed(storedName: string, exceptId: string): boolean {
    return this.db
      .all<MediaRow>('SELECT data FROM media WHERE deleted_at IS NULL AND id <> ?', exceptId)
      .some((row) => this.parse(row)?.storedName === storedName);
  }

  list(kind?: MediaKind): MediaAsset[] {
    const rows = kind
      ? this.db.all<MediaRow>(
          'SELECT data FROM media WHERE deleted_at IS NULL AND kind = ? ORDER BY sort_key, id',
          kind,
        )
      : this.db.all<MediaRow>(
          'SELECT data FROM media WHERE deleted_at IS NULL ORDER BY sort_key, id',
        );
    return rows.flatMap((row) => {
      const asset = this.parse(row);
      return asset ? [asset] : [];
    });
  }

  save(asset: MediaAsset): void {
    const valid = MediaAssetSchema.parse(asset);
    this.db.run(
      `INSERT INTO media (id, kind, sha256, sort_key, data, created_at, updated_at, rev, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         kind = excluded.kind, sha256 = excluded.sha256, sort_key = excluded.sort_key,
         data = excluded.data, updated_at = excluded.updated_at, rev = excluded.rev,
         deleted_at = excluded.deleted_at`,
      valid.id,
      valid.kind,
      valid.sha256,
      foldText(valid.fileName),
      JSON.stringify(valid),
      valid.createdAt,
      valid.updatedAt,
      valid.rev,
      valid.deletedAt ?? null,
    );
  }

  delete(id: string, now: Date): MediaAsset | null {
    const asset = this.get(id);
    if (!asset) return null;
    const iso = now.toISOString();
    this.save({ ...asset, deletedAt: iso, updatedAt: iso, rev: asset.rev + 1 });
    return asset;
  }

  private parse(row: MediaRow): MediaAsset | null {
    try {
      const parsed = MediaAssetSchema.safeParse(JSON.parse(row.data));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}
