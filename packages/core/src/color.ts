import { z } from 'zod';

/** CSS hex color, e.g. #000000 or #00b140. */
export const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a #rrggbb color');
