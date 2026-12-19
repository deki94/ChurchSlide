import {
  DEFAULT_SLIDE_STYLE,
  DEFAULT_TRANSITION,
  foldText,
  newEntityBase,
  ThemeSchema,
  type Theme,
} from '@churchslide/core';
import type { Database } from './database';

export class ThemeConflictError extends Error {
  constructor(readonly themeId: string) {
    super('This theme was changed somewhere else. Reload it and try again.');
    this.name = 'ThemeConflictError';
  }
}

/** What a theme is used for by default (R-THEME-2). Per output role comes with M7. */
export type ThemeUse = 'song' | 'text';

const DEFAULT_KEY: Record<ThemeUse, string> = {
  song: 'theme.default.song',
  text: 'theme.default.text',
};

interface ThemeRow extends Record<string, string | number | null> {
  data: string;
}

/** Themes in the library database (R-THEME-1/2). */
export class ThemeRepository {
  constructor(private readonly db: Database) {}

  /** Creates the built-in "Lyrics" theme when the library has none, and sets it as default. */
  ensureBuiltIns(now: Date): void {
    if (this.list().length > 0) return;
    const theme: Theme = {
      ...newEntityBase(now),
      name: 'Lyrics',
      style: DEFAULT_SLIDE_STYLE,
      transition: DEFAULT_TRANSITION,
    };
    this.save(theme);
    this.setDefault('song', theme.id);
    this.setDefault('text', theme.id);
  }

  get(id: string): Theme | null {
    const row = this.db.get<ThemeRow>(
      'SELECT data FROM themes WHERE id = ? AND deleted_at IS NULL',
      id,
    );
    return row ? this.parse(row) : null;
  }

  list(): Theme[] {
    return this.db
      .all<ThemeRow>('SELECT data FROM themes WHERE deleted_at IS NULL ORDER BY sort_key, id')
      .flatMap((row) => {
        const theme = this.parse(row);
        return theme ? [theme] : [];
      });
  }

  /** Saves a theme. `expectedRev`: the rev the editor started from (conflict check). */
  save(theme: Theme, expectedRev?: number): void {
    const valid = ThemeSchema.parse(theme);
    this.db.transaction(() => {
      const current = this.db.get<{ rev: number }>('SELECT rev FROM themes WHERE id = ?', valid.id);
      if (current && expectedRev !== undefined && current.rev !== expectedRev) {
        throw new ThemeConflictError(valid.id);
      }
      this.db.run(
        `INSERT INTO themes (id, name, sort_key, data, created_at, updated_at, rev, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           name = excluded.name, sort_key = excluded.sort_key, data = excluded.data,
           updated_at = excluded.updated_at, rev = excluded.rev, deleted_at = excluded.deleted_at`,
        valid.id,
        valid.name,
        foldText(valid.name),
        JSON.stringify(valid),
        valid.createdAt,
        valid.updatedAt,
        valid.rev,
        valid.deletedAt ?? null,
      );
    });
  }

  /** Trash a theme. The last theme and a theme used as a default cannot be deleted. */
  delete(id: string, now: Date): { ok: true } | { ok: false; error: string } {
    const theme = this.get(id);
    if (!theme) return { ok: false, error: 'Theme not found' };
    if (this.list().length <= 1) return { ok: false, error: 'The last theme cannot be deleted.' };
    if (Object.values(this.defaults()).includes(id)) {
      return { ok: false, error: 'This theme is a default. Choose another default first.' };
    }
    const iso = now.toISOString();
    this.save({ ...theme, deletedAt: iso, updatedAt: iso, rev: theme.rev + 1 });
    return { ok: true };
  }

  /** Default theme id per use; falls back to the first theme. */
  defaults(): Record<ThemeUse, string | null> {
    const first = this.list()[0]?.id ?? null;
    const read = (use: ThemeUse) => {
      const id = this.db.get<{ value: string }>(
        'SELECT value FROM app_meta WHERE key = ?',
        DEFAULT_KEY[use],
      )?.value;
      return id && this.get(id) ? id : first;
    };
    return { song: read('song'), text: read('text') };
  }

  setDefault(use: ThemeUse, themeId: string): void {
    if (!this.get(themeId)) throw new Error('Theme not found');
    this.db.run(
      'INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      DEFAULT_KEY[use],
      themeId,
    );
  }

  private parse(row: ThemeRow): Theme | null {
    try {
      const parsed = ThemeSchema.safeParse(JSON.parse(row.data));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}
