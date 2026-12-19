import { z } from 'zod';

/**
 * How the 1920x1080 canvas is fitted to an output (R-OUT-7):
 * - `contain`: keep aspect ratio, letterbox/pillarbox (default),
 * - `stretch`: fill the whole screen, even if the aspect ratio differs.
 * `scale` and offsets compensate overscan on TVs and projectors.
 */
export const OutputAdjustmentSchema = z.object({
  fit: z.enum(['contain', 'stretch']).default('contain'),
  /** 1 = full size. Below 1 shrinks the picture to undo TV overscan. */
  scale: z.number().min(0.5).max(1.1).default(1),
  /** Shift in output pixels. */
  offsetX: z.number().int().min(-500).max(500).default(0),
  offsetY: z.number().int().min(-500).max(500).default(0),
});
export type OutputAdjustment = z.infer<typeof OutputAdjustmentSchema>;

export const DEFAULT_OUTPUT_ADJUSTMENT: OutputAdjustment = {
  fit: 'contain',
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

/**
 * Fingerprint of a display, used to find "its" screen again after reboots and
 * re-plugging (ADR-0006). Width/height are physical pixels, x/y the position hint.
 */
export const DisplayMatchSchema = z.object({
  label: z.string().max(200),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  x: z.number().int(),
  y: z.number().int(),
});
export type DisplayMatch = z.infer<typeof DisplayMatchSchema>;

export const OutputRoleSchema = z.enum(['main', 'stage', 'stream']);
export type OutputRole = z.infer<typeof OutputRoleSchema>;

export const OutputConfigSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  role: OutputRoleSchema,
  enabled: z.boolean(),
  /** null = not assigned yet: the first free external display is used and remembered. */
  display: DisplayMatchSchema.nullable(),
  adjustment: OutputAdjustmentSchema.default(DEFAULT_OUTPUT_ADJUSTMENT),
});
export type OutputConfig = z.infer<typeof OutputConfigSchema>;

export const SETTINGS_SCHEMA_VERSION = 1;

/** Application settings stored in settings.json (ARCHITECTURE §8). */
export const AppSettingsSchema = z.object({
  schemaVersion: z.literal(SETTINGS_SCHEMA_VERSION),
  outputs: z.array(OutputConfigSchema).min(1).max(8),
  /** Logo image shown by the Logo panic action. */
  logoPath: z.string().max(4096).nullable().default(null),
});
export type AppSettings = z.infer<typeof AppSettingsSchema>;

export function defaultSettings(): AppSettings {
  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    outputs: [
      {
        id: 'main',
        name: 'Main',
        role: 'main',
        enabled: true,
        display: null,
        adjustment: { ...DEFAULT_OUTPUT_ADJUSTMENT },
      },
    ],
    logoPath: null,
  };
}
