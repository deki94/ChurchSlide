import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { AppSettingsSchema, defaultSettings, type AppSettings } from '@churchslide/core';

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
  const valid = AppSettingsSchema.parse(settings);
  mkdirSync(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(valid, null, 2)}\n`, 'utf8');
  renameSync(tempPath, filePath);
}
