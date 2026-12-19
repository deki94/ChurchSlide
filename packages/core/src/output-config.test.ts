import { describe, expect, it } from 'vitest';
import { AppSettingsSchema, defaultSettings, OutputAdjustmentSchema } from './output-config';

describe('settings schema', () => {
  it('accepts the defaults', () => {
    expect(AppSettingsSchema.parse(defaultSettings())).toEqual(defaultSettings());
  });

  it('fills missing adjustment and logo with defaults', () => {
    const { outputs } = defaultSettings();
    const output = outputs[0];
    const parsed = AppSettingsSchema.parse({
      schemaVersion: 1,
      outputs: [{ id: output?.id, name: 'Main', role: 'main', enabled: true, display: null }],
    });
    expect(parsed.outputs[0]?.adjustment).toEqual({
      fit: 'contain',
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    });
    expect(parsed.logoPath).toBeNull();
  });

  it('rejects unknown schema versions and out-of-range adjustments', () => {
    expect(AppSettingsSchema.safeParse({ ...defaultSettings(), schemaVersion: 2 }).success).toBe(
      false,
    );
    expect(OutputAdjustmentSchema.safeParse({ scale: 0.1 }).success).toBe(false);
    expect(OutputAdjustmentSchema.safeParse({ offsetX: 1.5 }).success).toBe(false);
  });
});
