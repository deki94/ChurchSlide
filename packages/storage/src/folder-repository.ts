import { FolderSchema, type Folder } from '@churchslide/core';
import type { Database } from './database';

interface FolderRow extends Record<string, string | number | null> {
  data: string;
}

/** Folders of the service list. Deleting only marks the row (tombstone). */
export class FolderRepository {
  constructor(private readonly db: Database) {}

  get(id: string): Folder | null {
    const row = this.db.get<FolderRow>(
      'SELECT data FROM folders WHERE id = ? AND deleted_at IS NULL',
      id,
    );
    return row ? this.parse(row) : null;
  }

  list(): Folder[] {
    return this.db
      .all<FolderRow>('SELECT data FROM folders WHERE deleted_at IS NULL ORDER BY name')
      .flatMap((row) => {
        const folder = this.parse(row);
        return folder ? [folder] : [];
      });
  }

  save(folder: Folder): void {
    const valid = FolderSchema.parse(folder);
    this.db.run(
      `INSERT INTO folders (id, name, parent_id, data, created_at, updated_at, rev, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         name = excluded.name, parent_id = excluded.parent_id, data = excluded.data,
         updated_at = excluded.updated_at, rev = excluded.rev, deleted_at = excluded.deleted_at`,
      valid.id,
      valid.name,
      valid.parentId ?? null,
      JSON.stringify(valid),
      valid.createdAt,
      valid.updatedAt,
      valid.rev,
      valid.deletedAt ?? null,
    );
  }

  delete(id: string, now: Date): boolean {
    const folder = this.get(id);
    if (!folder) return false;
    const iso = now.toISOString();
    this.save({ ...folder, deletedAt: iso, updatedAt: iso, rev: folder.rev + 1 });
    return true;
  }

  private parse(row: FolderRow): Folder | null {
    try {
      const parsed = FolderSchema.safeParse(JSON.parse(row.data));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}
