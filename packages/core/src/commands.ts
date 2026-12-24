import { z } from 'zod';
import { HexColorSchema } from './color';
import { SlideStyleSchema } from './theme';
import { TimerContentSchema } from './timer';
import { SlideDesignSchema } from './slide-design';

/** Maximum length of free text sent to an output in one command. */
export const MAX_SLIDE_TEXT_LENGTH = 10_000;

export const LayerSchema = z.enum(['background', 'slide', 'overlay']);
export type Layer = z.infer<typeof LayerSchema>;

export const MediaIdSchema = z.string().min(1).max(200);

export { HexColorSchema } from './color';

/**
 * Content of the background layer.
 * `mediaId` refers to a media item registered in the main process; output windows
 * resolve it to a URL. (The media library itself comes in ROADMAP M6.)
 */
export const BackgroundContentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('color'), color: HexColorSchema }),
  z.object({ kind: z.literal('video'), mediaId: MediaIdSchema, loop: z.boolean() }),
  z.object({ kind: z.literal('image'), mediaId: MediaIdSchema }),
]);
export type BackgroundContent = z.infer<typeof BackgroundContentSchema>;

/**
 * Screen mode overrides all layers without clearing them (panic actions, R-OP-3):
 * - `normal`: layers are visible,
 * - `black`: outputs show pure black,
 * - `logo`: outputs show the church logo (black if no logo is set).
 */
export const ScreenModeSchema = z.enum(['normal', 'black', 'logo']);
export type ScreenMode = z.infer<typeof ScreenModeSchema>;

/** One slide of a presentation as it was when taken live (live snapshot rule, ARCHITECTURE §7). */
export const PresentationSlideSchema = z.object({
  /** Section label, e.g. "Chorus". */
  label: z.string().max(100),
  text: z.string().max(MAX_SLIDE_TEXT_LENGTH),
  /** Picture filling the screen behind the text (announcements, 6.4). */
  imageId: MediaIdSchema.optional(),
  /** Slide made in the slide editor; drawn instead of text + theme. */
  design: SlideDesignSchema.optional(),
});
export type PresentationSlide = z.infer<typeof PresentationSlideSchema>;

const SourceIdSchema = z.string().min(1).max(64);

/** What the slides came from. More kinds (scripture, announcements) follow. */
export const PresentationSourceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('song'),
    id: SourceIdSchema,
    title: z.string().max(200),
    arrangementId: z.string().max(64).optional(),
    /** Playlist item it was taken from, if any (highlights the live item). */
    itemId: z.string().max(64).optional(),
  }),
  z.object({
    /** A video played in front (ROADMAP 6.3). `id` is the media id; it has one slide. */
    kind: z.literal('video'),
    id: SourceIdSchema,
    title: z.string().max(200),
    itemId: z.string().max(64).optional(),
    loop: z.boolean(),
    /** Sound on the main output. */
    audio: z.boolean(),
  }),
  z.object({
    /** A countdown or clock (ROADMAP 7). `id` is the item id; it has one slide. */
    kind: z.literal('timer'),
    id: SourceIdSchema,
    title: z.string().max(200),
    itemId: z.string().max(64).optional(),
    timer: TimerContentSchema,
    /** Objects on the screen; texts may show {countdown} / {clock}. */
    design: SlideDesignSchema,
    /** At 0:00: stay there, or the control window moves on to the next item. */
    onEnd: z.enum(['hold', 'next']),
  }),
  z.object({
    /** Announcement slides of a service item (6.4). `id` is the item id. */
    kind: z.literal('slides'),
    id: SourceIdSchema,
    title: z.string().max(200),
    itemId: z.string().max(64).optional(),
  }),
]);
export type PresentationSource = z.infer<typeof PresentationSourceSchema>;

/**
 * Every operator action is a Command (ADR-0003).
 * Commands are plain serializable objects, validated at the Engine boundary.
 */
export const CommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('slide.showText'),
    text: z.string().max(MAX_SLIDE_TEXT_LENGTH),
    /** Look of the slide; the built-in default when left out. */
    style: SlideStyleSchema.optional(),
  }),
  z.object({
    type: z.literal('background.set'),
    background: BackgroundContentSchema,
  }),
  z.object({
    type: z.literal('layer.clear'),
    layer: z.union([LayerSchema, z.literal('all')]),
  }),
  z.object({
    type: z.literal('screen.setMode'),
    mode: ScreenModeSchema,
  }),
  z.object({
    /** Takes an item live: its slides are snapshotted, `index` is shown. */
    type: z.literal('presentation.show'),
    source: PresentationSourceSchema,
    slides: z.array(PresentationSlideSchema).min(1).max(1000),
    index: z.number().int().min(0),
    style: SlideStyleSchema.optional(),
  }),
  z.object({ type: z.literal('presentation.goto'), index: z.number().int().min(0) }),
  z.object({ type: z.literal('presentation.next') }),
  z.object({
    /** Play/pause/seek the live video (6.3). Outputs jump to `positionMs` and play or hold. */
    type: z.literal('video.playback'),
    playing: z.boolean(),
    positionMs: z.number().int().min(0).max(86_400_000),
  }),
  z.object({ type: z.literal('presentation.previous') }),
  z.object({
    type: z.literal('logo.set'),
    /** Image shown in logo mode; null removes it. */
    mediaId: MediaIdSchema.nullable(),
  }),
]);

export type Command = z.infer<typeof CommandSchema>;
export type CommandType = Command['type'];

/** Where a command came from. Used for logging and, later, permissions. */
export type CommandSource = 'control-ui' | 'keyboard' | 'api' | 'automation' | 'test';
