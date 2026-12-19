import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SLIDE_STYLE, touchEntity, type Theme } from '@churchslide/core';
import { openDatabase, type Database } from './database';
import { runMigrations } from './migrate';
import { MIGRATIONS } from './migrations';
import { ThemeConflictError, ThemeRepository } from './theme-repository';

let dir: string;
let db: Database;
let themes: ThemeRepository;
const now = new Date('2026-12-19T10:00:00Z');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cs-themes-'));
  db = openDatabase(join(dir, 'library.db'));
  runMigrations(db, MIGRATIONS);
  themes = new ThemeRepository(db);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const copyOf = (theme: Theme, name: string): Theme => ({
  ...theme,
  id: '01936b2a-0000-7000-8000-00000000000' + String(name.length % 10),
  name,
  rev: 1,
});

describe('ThemeRepository', () => {
  it('creates one built-in default theme, only once', () => {
    themes.ensureBuiltIns(now);
    themes.ensureBuiltIns(now);
    const list = themes.list();
    expect(list.map((t) => t.name)).toEqual(['Lyrics']);
    expect(list[0]?.style).toEqual(DEFAULT_SLIDE_STYLE);
    expect(themes.defaults()).toEqual({ song: list[0]?.id, text: list[0]?.id });
  });

  it('saves changes with a conflict check', () => {
    themes.ensureBuiltIns(now);
    const theme = themes.list()[0];
    if (!theme) throw new Error('no theme');
    const changed = touchEntity({ ...theme, name: 'Big' }, now);
    themes.save(changed, theme.rev);
    expect(themes.get(theme.id)?.name).toBe('Big');
    expect(() => themes.save(touchEntity({ ...theme, name: 'Stale' }, now), theme.rev)).toThrow(
      ThemeConflictError,
    );
  });

  it('protects the last theme and default themes from deletion', () => {
    themes.ensureBuiltIns(now);
    const lyrics = themes.list()[0];
    if (!lyrics) throw new Error('no theme');
    expect(themes.delete(lyrics.id, now).ok).toBe(false);
    const other = copyOf(lyrics, 'Announcements');
    themes.save(other);
    expect(themes.delete(lyrics.id, now).ok).toBe(false); // still the default
    themes.setDefault('song', other.id);
    themes.setDefault('text', other.id);
    expect(themes.delete(lyrics.id, now)).toEqual({ ok: true });
    expect(themes.list().map((t) => t.name)).toEqual(['Announcements']);
  });

  it('falls back to the first theme when the saved default is gone', () => {
    themes.ensureBuiltIns(now);
    db.run("UPDATE app_meta SET value = 'missing' WHERE key = 'theme.default.song'");
    expect(themes.defaults().song).toBe(themes.list()[0]?.id);
  });
});
