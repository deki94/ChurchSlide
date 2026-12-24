import { z } from 'zod';
import { HexColorSchema } from './color';
import { newId } from './ids';
import type { SlideStyle } from './theme';

/**
 * A slide built from objects placed on the 1920×1080 canvas (FreeShow-like slide editor,
 * Deki 2026-12-24). Used by countdown items first; text and announcement slides follow.
 */
export const CANVAS_W = 1920;
export const CANVAS_H = 1080;

const IdSchema = z.string().min(1).max(64);

/** Position and size on the canvas. Objects may stick out a little (cut at the edge). */
const BoxSchema = {
  x: z
    .number()
    .min(-CANVAS_W)
    .max(CANVAS_W * 2),
  y: z
    .number()
    .min(-CANVAS_H)
    .max(CANVAS_H * 2),
  width: z
    .number()
    .min(10)
    .max(CANVAS_W * 2),
  height: z
    .number()
    .min(10)
    .max(CANVAS_H * 2),
};

export const DesignTextSchema = z.object({
  id: IdSchema,
  kind: z.literal('text'),
  ...BoxSchema,
  /** May contain `{countdown}` (time left) and `{clock}` (time of day). */
  text: z.string().max(2000),
  fontFamily: z.string().trim().min(1).max(100),
  fontSize: z.number().min(8).max(800),
  color: HexColorSchema,
  bold: z.boolean(),
  italic: z.boolean(),
  align: z.enum(['left', 'center', 'right']),
  verticalAlign: z.enum(['top', 'middle', 'bottom']),
  /** Soft shadow so text stays readable over pictures. */
  shadow: z.boolean(),
});
export type DesignText = z.infer<typeof DesignTextSchema>;

export const DesignImageSchema = z.object({
  id: IdSchema,
  kind: z.literal('image'),
  ...BoxSchema,
  mediaId: IdSchema,
  fit: z.enum(['contain', 'cover']),
});
export type DesignImage = z.infer<typeof DesignImageSchema>;

export const DesignObjectSchema = z.discriminatedUnion('kind', [
  DesignTextSchema,
  DesignImageSchema,
]);
export type DesignObject = z.infer<typeof DesignObjectSchema>;

export const SlideDesignSchema = z.object({
  background: z.object({
    color: HexColorSchema,
    /** Picture filling the screen; drawn over the colour. */
    imageId: IdSchema.optional(),
  }),
  /** Back to front. */
  objects: z.array(DesignObjectSchema).max(50),
});
export type SlideDesign = z.infer<typeof SlideDesignSchema>;

export const COUNTDOWN_TOKEN = '{countdown}';
export const CLOCK_TOKEN = '{clock}';

/** Replaces the live tokens of a text object. */
export function fillTokens(text: string, values: { countdown: string; clock: string }): string {
  return text.replaceAll(COUNTDOWN_TOKEN, values.countdown).replaceAll(CLOCK_TOKEN, values.clock);
}

/** True when the text changes with time (redraw each second). */
export function hasLiveTokens(design: SlideDesign): boolean {
  return design.objects.some(
    (object) =>
      object.kind === 'text' &&
      (object.text.includes(COUNTDOWN_TOKEN) || object.text.includes(CLOCK_TOKEN)),
  );
}

export function newTextObject(
  text: string,
  box: Partial<Pick<DesignText, 'x' | 'y' | 'width' | 'height' | 'fontSize'>> = {},
): DesignText {
  return {
    id: newId(),
    kind: 'text',
    x: box.x ?? 360,
    y: box.y ?? 440,
    width: box.width ?? 1200,
    height: box.height ?? 200,
    text,
    fontFamily: 'Segoe UI',
    fontSize: box.fontSize ?? 96,
    color: '#ffffff',
    bold: true,
    italic: false,
    align: 'center',
    verticalAlign: 'middle',
    shadow: true,
  };
}

export function newImageObject(mediaId: string): DesignImage {
  return {
    id: newId(),
    kind: 'image',
    x: 660,
    y: 290,
    width: 600,
    height: 500,
    mediaId,
    fit: 'contain',
  };
}

/** Starting design of a countdown: text above, the time, text below. */
export function defaultCountdownDesign(options: {
  label?: string | undefined;
  clock?: boolean;
}): SlideDesign {
  return {
    background: { color: '#000000' },
    objects: [
      newTextObject(options.label ?? 'Service starts in', { y: 200, height: 160, fontSize: 96 }),
      newTextObject(options.clock ? CLOCK_TOKEN : COUNTDOWN_TOKEN, {
        y: 380,
        height: 360,
        fontSize: 300,
      }),
    ],
  };
}

/** Keeps an object at least partly on the canvas after a move. */
export function clampBox<T extends { x: number; y: number; width: number; height: number }>(
  object: T,
): T {
  const margin = 40;
  const width = Math.min(Math.max(object.width, 20), CANVAS_W * 2);
  const height = Math.min(Math.max(object.height, 20), CANVAS_H * 2);
  return {
    ...object,
    width,
    height,
    x: Math.min(Math.max(object.x, margin - width), CANVAS_W - margin),
    y: Math.min(Math.max(object.y, margin - height), CANVAS_H - margin),
  };
}

/** Moves an object one step towards the front (+1) or back (-1). */
export function reorderObject(design: SlideDesign, id: string, delta: 1 | -1): SlideDesign {
  const objects = [...design.objects];
  const index = objects.findIndex((o) => o.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= objects.length) return design;
  const [moved] = objects.splice(index, 1);
  if (moved) objects.splice(target, 0, moved);
  return { ...design, objects };
}

/**
 * A text slide (theme look) as a design, so it can be opened in the slide editor: the theme's
 * background, the picture, and one text object in the theme's text box.
 */
export function designFromSlide(
  slide: { text: string; imageId?: string | undefined },
  style: SlideStyle,
): SlideDesign {
  const { text, textBox } = style;
  return {
    background: {
      color: style.background.kind === 'color' ? style.background.color : '#000000',
      ...(slide.imageId ? { imageId: slide.imageId } : {}),
    },
    objects:
      slide.text.trim() === ''
        ? []
        : [
            {
              id: newId(),
              kind: 'text',
              ...textBox,
              text: text.uppercase ? slide.text.toUpperCase() : slide.text,
              fontFamily: text.fontFamily,
              fontSize: text.fontSize,
              color: text.color,
              bold: text.fontWeight >= 600,
              italic: text.italic,
              align: text.align,
              verticalAlign: text.verticalAlign,
              shadow: text.shadow.opacity > 0,
            },
          ],
  };
}

/** Plain text of a design (its text objects, top to bottom), for cards and search. */
export function designText(design: SlideDesign): string {
  return design.objects
    .flatMap((o) => (o.kind === 'text' ? [o] : []))
    .sort((a, b) => a.y - b.y)
    .map((o) => o.text.trim())
    .filter(Boolean)
    .join('\n');
}
