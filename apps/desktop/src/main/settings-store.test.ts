import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultSettings } from '@churchslide/core';
import { loadSettings, saveSettings } from './settings-store';

const dirs: string[] = [];
const tempFile = () => {
  const dir = mkdtempSync(join(tmpdir(), 'cs-settings-'));
  dirs.push(dir);
  return join(dir, 'settings.json');
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('settings store', () => {
  it('returns defaults when there is no file', () => {
    expect(loadSettings(tempFile())).toEqual({ settings: defaultSettings() });
  });

  it('round-trips saved settings', () => {
    const file = tempFile();
    const settings = defaultSettings();
    settings.logoPath = 'C:\\Church\\logo.png';
    const output = settings.outputs[0];
    if (output) output.adjustment = { fit: 'stretch', scale: 0.95, offsetX: 4, offsetY: -2 };
    saveSettings(file, settings);
    expect(loadSettings(file)).toEqual({ settings });
    expect(existsSync(`${file}.tmp`)).toBe(false);
  });

  it('moves a corrupt file aside and starts with defaults', () => {
    const file = tempFile();
    writeFileSync(file, '{ not json');
    const result = loadSettings(file, () => new Date('2026-12-19T10:00:00Z'));
    expect(result.settings).toEqual(defaultSettings());
    expect(result.problem).toContain('broken');
    const names = readdirSync(join(file, '..'));
    expect(names).toContain('settings.json.broken-2026-12-19T10-00-00-000Z');
    expect(names).not.toContain('settings.json');
  });

  it('treats a schema mismatch like corruption', () => {
    const file = tempFile();
    writeFileSync(file, JSON.stringify({ schemaVersion: 99 }));
    expect(loadSettings(file).problem).toBeDefined();
  });

  it('refuses to save invalid settings', () => {
    const file = tempFile();
    expect(() => saveSettings(file, { ...defaultSettings(), outputs: [] })).toThrow();
    expect(existsSync(file)).toBe(false);
  });
});
