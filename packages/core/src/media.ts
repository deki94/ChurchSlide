import { z } from 'zod';
import { EntityBaseSchema } from './entity';

export const MediaKindSchema = z.enum(['image', 'video']);
export type MediaKind = z.infer<typeof MediaKindSchema>;

/**
 * ok: ready · missing: the stored copy is gone · unsupported: the file cannot be shown
 * (R-MEDIA-2: flagged before it goes live) · pending: metadata not read yet.
 */
export const MediaStatusSchema = z.enum(['ok', 'missing', 'unsupported', 'pending']);
export type MediaStatus = z.infer<typeof MediaStatusSchema>;

/** A picture or video copied into the library (ARCHITECTURE §7). */
export const MediaAssetSchema = EntityBaseSchema.extend({
  kind: MediaKindSchema,
  /** Original file name, shown to the operator. */
  fileName: z.string().min(1).max(260),
  /** File name inside the managed media folder (`<sha256>.<ext>`). */
  storedName: z.string().min(1).max(100),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  sizeBytes: z.number().int().min(0),
  width: z.number().int().min(0).optional(),
  height: z.number().int().min(0).optional(),
  durationMs: z.number().int().min(0).optional(),
  status: MediaStatusSchema,
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

/** Probed by the control window after import (it can decode media; the main process does not). */
export const MediaProbeSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    width: z.number().int().min(0).max(20000),
    height: z.number().int().min(0).max(20000),
    durationMs: z.number().int().min(0).optional(),
    /** JPEG data URL of a small preview picture. */
    thumbnail: z.string().startsWith('data:image/jpeg;base64,').max(2_000_000).optional(),
  }),
  z.object({ ok: z.literal(false), error: z.string().max(500) }),
]);
export type MediaProbe = z.infer<typeof MediaProbeSchema>;
