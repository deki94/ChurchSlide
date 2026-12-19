import { z } from 'zod';
import { HexColorSchema } from './color';
import { EntityBaseSchema } from './entity';

/** Fonts that exist on every Windows 10/11 PC (bundled fonts may come later). */
export const SAFE_FONTS = [
  'Segoe UI',
  'Arial',
  'Arial Black',
  'Calibri',
  'Cambria',
  'Georgia',
  'Tahoma',
  'Trebuchet MS',
  'Verdana',
] as const;

export const TextStyleSchema = z.object({
  fontFamily: z.string().trim().min(1).max(100),
  fontWeight: z.number().int().min(100).max(900),
  italic: z.boolean(),
  /** Largest size in canvas pixels (1920×1080); auto-fit shrinks down to `minFontSize`. */
  fontSize: z.number().min(10).max(300),
  minFontSize: z.number().min(10).max(300),
  color: HexColorSchema,
  lineHeight: z.number().min(0.8).max(2.5),
  uppercase: z.boolean(),
  align: z.enum(['left', 'center', 'right']),
  verticalAlign: z.enum(['top', 'middle', 'bottom']),
  /** Outline around letters (good for text over video). 0 = none. */
  outline: z.object({ width: z.number().min(0).max(20), color: HexColorSchema }),
  /** Drop shadow. `opacity` 0 = none. */
  shadow: z.object({
    color: HexColorSchema,
    opacity: z.number().min(0).max(1),
    blur: z.number().min(0).max(60),
    offsetY: z.number().min(-40).max(40),
  }),
});
export type TextStyle = z.infer<typeof TextStyleSchema>;

/** Rectangle on the 1920×1080 canvas. */
export const CanvasRectSchema = z
  .object({
    x: z.number().min(0).max(1920),
    y: z.number().min(0).max(1080),
    width: z.number().min(100).max(1920),
    height: z.number().min(60).max(1080),
  })
  .refine((rect) => rect.x + rect.width <= 1920 && rect.y + rect.height <= 1080, {
    message: 'Text box must stay inside the screen',
  });
export type CanvasRect = z.infer<typeof CanvasRectSchema>;

/**
 * Background drawn behind the text of a slide. `none` lets the background layer
 * (video, image) show through. Images arrive with the media library (M6).
 */
export const SlideBackgroundSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({ kind: z.literal('color'), color: HexColorSchema }),
]);

export const TransitionSchema = z.object({
  kind: z.enum(['fade', 'cut']),
  durationMs: z.number().int().min(0).max(3000),
});
export type Transition = z.infer<typeof TransitionSchema>;

/** Everything needed to draw a text slide; carried with live slides so outputs stay pure views. */
export const SlideStyleSchema = z.object({
  text: TextStyleSchema.refine((style) => style.minFontSize <= style.fontSize, {
    message: 'Minimum size must not be larger than the size',
  }),
  textBox: CanvasRectSchema,
  background: SlideBackgroundSchema,
  /** How this slide appears (from the theme). Left out = cut. */
  transition: TransitionSchema.optional(),
});
export type SlideStyle = z.infer<typeof SlideStyleSchema>;

/** A saved look for slides (R-THEME-1). Stored in the library. */
export const ThemeSchema = EntityBaseSchema.extend({
  name: z.string().trim().min(1).max(80),
  style: SlideStyleSchema,
  transition: TransitionSchema,
});
export type Theme = z.infer<typeof ThemeSchema>;

/** Built-in look used when nothing else is chosen. Readable over video on any projector. */
export const DEFAULT_SLIDE_STYLE: SlideStyle = {
  text: {
    fontFamily: 'Segoe UI',
    fontWeight: 600,
    italic: false,
    fontSize: 96,
    minFontSize: 44,
    color: '#ffffff',
    lineHeight: 1.2,
    uppercase: false,
    align: 'center',
    verticalAlign: 'middle',
    outline: { width: 0, color: '#000000' },
    shadow: { color: '#000000', opacity: 0.8, blur: 12, offsetY: 4 },
  },
  textBox: { x: 96, y: 80, width: 1728, height: 920 },
  background: { kind: 'none' },
};

export const DEFAULT_TRANSITION: Transition = { kind: 'fade', durationMs: 300 };
