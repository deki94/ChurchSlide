import { z } from 'zod';
import { EntityBaseSchema, newEntityBase } from './entity';
import { newId } from './ids';
import { SlideDesignSchema } from './slide-design';

const IdSchema = z.string().min(1).max(64);

/** Bible reference (used by scripture items, M8). Book = OSIS id, e.g. "JHN". */
export const ScriptureRefSchema = z.object({
  book: z.string().min(2).max(8),
  chapter: z.number().int().min(1),
  verseFrom: z.number().int().min(1),
  chapterTo: z.number().int().min(1).optional(),
  verseTo: z.number().int().min(1).optional(),
});
export type ScriptureRef = z.infer<typeof ScriptureRefSchema>;

/** One announcement slide: text, a picture filling the screen, or both (R-MEDIA-4). */
export const CustomSlideSchema = z.object({
  /** Plain text of the slide (also kept for designed slides: cards, search, Next preview). */
  text: z.string().max(2000),
  imageId: IdSchema.optional(),
  /** Objects placed in the slide editor; when set, the slide is drawn from it (not the theme). */
  design: SlideDesignSchema.optional(),
});
export type CustomSlide = z.infer<typeof CustomSlideSchema>;

const itemBase = { id: IdSchema, themeId: IdSchema.optional() };

/** One entry of a service order (R-PL-1). Kinds other than song/header get their UI in M6–M8. */
export const PlaylistItemSchema = z.discriminatedUnion('kind', [
  z.object({
    ...itemBase,
    kind: z.literal('song'),
    songId: IdSchema,
    arrangementId: IdSchema.optional(),
  }),
  z.object({
    ...itemBase,
    kind: z.literal('scripture'),
    refs: z.array(ScriptureRefSchema).min(1).max(20),
    translationIds: z.array(IdSchema).min(1).max(2),
  }),
  z.object({
    ...itemBase,
    kind: z.literal('media'),
    mediaId: IdSchema,
    loop: z.boolean(),
    autoAdvance: z.boolean(),
    audio: z.boolean(),
  }),
  z.object({
    ...itemBase,
    kind: z.literal('slides'),
    title: z.string().trim().min(1).max(200),
    slides: z.array(CustomSlideSchema).max(200),
  }),
  z.object({
    ...itemBase,
    kind: z.literal('countdown'),
    /** To a clock time, for a duration, or just the time of day (`clock`). */
    mode: z.enum(['untilTime', 'duration', 'clock']),
    /** "HH:MM" for untilTime, whole seconds as text for duration, empty for clock. */
    target: z.string().max(20),
    /** Name in the service order. */
    label: z.string().max(100).optional(),
    onEnd: z.enum(['hold', 'next']),
    /** What the screen looks like (objects on the canvas); a default design when left out. */
    design: SlideDesignSchema.optional(),
  }),
  z.object({ ...itemBase, kind: z.literal('header'), title: z.string().trim().min(1).max(200) }),
]);
export type PlaylistItem = z.infer<typeof PlaylistItemSchema>;

export const PlaylistSchema = EntityBaseSchema.extend({
  name: z.string().trim().min(1).max(120),
  /** Day of the service, "YYYY-MM-DD". */
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  /** Folder in the service list; top level when left out. */
  folderId: IdSchema.optional(),
  items: z.array(PlaylistItemSchema).max(500),
}).refine((playlist) => new Set(playlist.items.map((i) => i.id)).size === playlist.items.length, {
  message: 'Duplicate item id',
});
export type Playlist = z.infer<typeof PlaylistSchema>;

export interface PlaylistSummary {
  id: string;
  name: string;
  date: string | null;
  folderId: string | null;
  itemCount: number;
  updatedAt: string;
}

export function playlistSummary(playlist: Playlist): PlaylistSummary {
  return {
    id: playlist.id,
    name: playlist.name,
    date: playlist.date ?? null,
    folderId: playlist.folderId ?? null,
    itemCount: playlist.items.length,
    updatedAt: playlist.updatedAt,
  };
}

export function createPlaylist(
  name: string,
  now: Date,
  date?: string,
  folderId?: string,
): Playlist {
  return PlaylistSchema.parse({
    ...newEntityBase(now),
    name,
    ...(date ? { date } : {}),
    ...(folderId ? { folderId } : {}),
    items: [],
  });
}

// --- Pure editing helpers (used by the playlist UI; all return new playlists) ---------------

type NewItem = PlaylistItem extends infer T
  ? T extends PlaylistItem
    ? Omit<T, 'id'>
    : never
  : never;

/** Inserts an item at `index` (end when left out). */
export function addItem(playlist: Playlist, item: NewItem, index?: number): Playlist {
  const items = [...playlist.items];
  const at = index === undefined ? items.length : Math.min(Math.max(index, 0), items.length);
  items.splice(at, 0, { ...item, id: newId() } as PlaylistItem);
  return { ...playlist, items };
}

/** Moves an item to `toIndex` (index in the list after removal). */
export function moveItem(playlist: Playlist, itemId: string, toIndex: number): Playlist {
  const from = playlist.items.findIndex((item) => item.id === itemId);
  if (from < 0) return playlist;
  const items = [...playlist.items];
  const [moved] = items.splice(from, 1);
  if (!moved) return playlist;
  items.splice(Math.min(Math.max(toIndex, 0), items.length), 0, moved);
  return { ...playlist, items };
}

/** Puts a copy (new id) right after the item. */
export function duplicateItem(playlist: Playlist, itemId: string): Playlist {
  const index = playlist.items.findIndex((item) => item.id === itemId);
  const item = playlist.items[index];
  if (!item) return playlist;
  const items = [...playlist.items];
  items.splice(index + 1, 0, { ...item, id: newId() });
  return { ...playlist, items };
}

export function removeItem(playlist: Playlist, itemId: string): Playlist {
  return { ...playlist, items: playlist.items.filter((item) => item.id !== itemId) };
}

export function updateItem(
  playlist: Playlist,
  itemId: string,
  change: (item: PlaylistItem) => PlaylistItem,
): Playlist {
  return {
    ...playlist,
    items: playlist.items.map((item) =>
      item.id === itemId ? { ...change(item), id: item.id } : item,
    ),
  };
}

/**
 * Plain text → announcement slides: an empty line starts a new slide (like typing lyrics).
 * Lines are trimmed at the end; empty slides are dropped.
 */
export function textToSlides(text: string): CustomSlide[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trimEnd())
        .join('\n')
        .replace(/^\n+|\n+$/g, ''),
    )
    .filter((block) => block.trim() !== '')
    .map((block) => ({ text: block }));
}
