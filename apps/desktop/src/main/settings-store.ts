import { existsSync, readFileSync, renameSync } from 'node:fs';
import { AppSettingsSchema, defaultSettings, type AppSettings } from '@churchslide/core';
import { writeJsonAtomic } from './json-file';

export interface LoadResult {
  settings: AppSettings;
  /** Set when the file existed but could not be used; it was moved aside. */
  problem?: string;
}

/**
 * Loads settings.json. A missing file gives defaults. A corrupt or invalid file is
 * renamed to `settings.json.broken-<timestamp>` (never silently deleted) and
 * defaults are used, so the app always starts.
 */
export function loadSettings(filePath: string, now: () => Date = () => new Date()): LoadResult {
  if (!existsSync(filePath)) return { settings: defaultSettings() };
  try {
    const parsed = AppSettingsSchema.safeParse(JSON.parse(readFileSync(filePath, 'utf8')));
    if (parsed.success) return { settings: parsed.data };
    throw new Error(parsed.error.message);
  } catch (error) {
    const stamp = now().toISOString().replace(/[:.]/g, '-');
    const brokenPath = `${filePath}.broken-${stamp}`;
    try {
      renameSync(filePath, brokenPath);
    } catch {
      // Keep going with defaults even if the file cannot be moved.
    }
    return {
      settings: defaultSettings(),
      problem: `Settings file was invalid and has been moved to ${brokenPath}: ${String(error)}`,
    };
  }
}

/** Writes settings atomically: write a temp file, then rename over the old one. */
export function saveSettings(filePath: string, settings: AppSettings): void {
  writeJsonAtomic(filePath, AppSettingsSchema.parse(settings));
}
