import type { Command, PresentationSlide, PresentationSource } from './commands';
import type { PlaylistItem } from './playlist';
import { generateSongSlides } from './song-slides';
import type { Song } from './song';
import type { SlideStyle } from './theme';
import type { MediaAsset } from './media';
import { resolveTimeOfDay, type TimerContent } from './timer';
import { defaultCountdownDesign, type SlideDesign } from './slide-design';

/** Item kinds that can be taken live today (more with M6–M8). */
function isPlayable(item: PlaylistItem): boolean {
  return (
    item.kind === 'song' ||
    item.kind === 'media' ||
    item.kind === 'slides' ||
    item.kind === 'countdown'
  );
}

/**
 * The next (or previous) item that can go live, skipping section headers and kinds
 * that are not supported yet. Null at the end (start) of the service.
 */
export function adjacentPlayableItem(
  items: readonly PlaylistItem[],
  currentItemId: string,
  direction: 1 | -1,
): PlaylistItem | null {
  const index = items.findIndex((item) => item.id === currentItemId);
  if (index < 0) return null;
  for (let i = index + direction; i >= 0 && i < items.length; i += direction) {
    const item = items[i];
    if (item && isPlayable(item)) return item;
  }
  return null;
}

export interface SongPresentation {
  source: PresentationSource;
  slides: PresentationSlide[];
}

/** Snapshot of a song for `presentation.show` (live snapshot rule). Null when it has no slides. */
export function songPresentation(
  song: Song,
  options: { itemId?: string; arrangementId?: string } = {},
): SongPresentation | null {
  const arrangementId = song.arrangements.some((a) => a.id === options.arrangementId)
    ? options.arrangementId
    : song.defaultArrangementId;
  const slides = generateSongSlides(song, arrangementId).map((slide) => ({
    label: slide.sectionLabel,
    text: slide.text,
  }));
  if (slides.length === 0) return null;
  return {
    source: {
      kind: 'song',
      id: song.id,
      title: song.title,
      ...(arrangementId ? { arrangementId } : {}),
      ...(options.itemId ? { itemId: options.itemId } : {}),
    },
    slides,
  };
}

export interface ItemContext {
  items: readonly PlaylistItem[];
  /** Songs of the playlist, loaded by the control window. */
  songs: ReadonlyMap<string, Song>;
  /** Theme style for an item (item theme → song theme → default). `song` is null for other items. */
  styleFor: (item: PlaylistItem, song: Song | null) => SlideStyle;
  /** Media of the library, for media items (6.3). Items without a playable file are skipped. */
  media?: ReadonlyMap<string, Pick<MediaAsset, 'kind' | 'fileName' | 'status'>>;
  /** Current time in epoch ms (countdowns start from it). Defaults to the system clock. */
  now?: () => number;
}

/** Display title of a media file: the file name without its extension. */
export function mediaTitle(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

/** `presentation.show` for a video media item; null when the file cannot be played. */
export function videoItemCommand(
  item: Extract<PlaylistItem, { kind: 'media' }>,
  asset: Pick<MediaAsset, 'kind' | 'fileName' | 'status'> | undefined,
): Command | null {
  if (!asset || asset.kind !== 'video' || asset.status !== 'ok') return null;
  const title = mediaTitle(asset.fileName);
  return {
    type: 'presentation.show',
    source: {
      kind: 'video',
      id: item.mediaId,
      title,
      itemId: item.id,
      loop: item.loop,
      audio: item.audio,
    },
    slides: [{ label: 'Video', text: title }],
    index: 0,
  };
}

/**
 * `presentation.show` for announcement slides at the first slide. Pictures that are missing or
 * not usable are left out (never a broken picture on screen); empty slides are skipped.
 */
export function slidesItemCommand(
  item: Extract<PlaylistItem, { kind: 'slides' }>,
  context: Pick<ItemContext, 'media' | 'styleFor'>,
): Extract<Command, { type: 'presentation.show' }> | null {
  const slides = item.slides.flatMap((slide, index): PresentationSlide[] => {
    if (slide.design) {
      const design = usableDesign(slide.design, context.media);
      return [{ label: `Slide ${index + 1}`, text: slide.text, design }];
    }
    const asset = slide.imageId ? context.media?.get(slide.imageId) : undefined;
    const imageId = asset?.kind === 'image' && asset.status === 'ok' ? slide.imageId : undefined;
    if (!imageId && slide.text.trim() === '') return [];
    return [{ label: `Slide ${index + 1}`, text: slide.text, ...(imageId ? { imageId } : {}) }];
  });
  if (slides.length === 0) return null;
  return {
    type: 'presentation.show',
    source: { kind: 'slides', id: item.id, title: item.title, itemId: item.id },
    slides,
    index: 0,
    style: context.styleFor(item, null),
  };
}

/** Default title of a countdown item. */
export function countdownTitle(item: Extract<PlaylistItem, { kind: 'countdown' }>): string {
  if (item.label?.trim()) return item.label.trim();
  if (item.mode === 'clock') return 'Clock';
  if (item.mode === 'untilTime') return `Countdown to ${item.target}`;
  const seconds = Number(item.target);
  return `Countdown ${Math.round(seconds / 60)} min`;
}

/** What the timer counts to, from `nowMs`. Null when the item's time is not valid. */
export function countdownTimer(
  item: Extract<PlaylistItem, { kind: 'countdown' }>,
  nowMs: number,
): TimerContent | null {
  if (item.mode === 'clock') return { kind: 'clock' };
  if (item.mode === 'untilTime') {
    const endsAt = resolveTimeOfDay(item.target, nowMs);
    return endsAt === null ? null : { kind: 'countdown', endsAt };
  }
  const seconds = Number(item.target);
  if (!Number.isInteger(seconds) || seconds <= 0 || seconds > 24 * 3600) return null;
  return { kind: 'countdown', endsAt: nowMs + seconds * 1000 };
}

/** Leaves out pictures that are missing or not usable (never a broken picture on screen). */
export function usableDesign(design: SlideDesign, media: ItemContext['media']): SlideDesign {
  const usable = (id: string) => {
    const asset = media?.get(id);
    return asset?.kind === 'image' && asset.status === 'ok';
  };
  const { imageId, ...background } = design.background;
  return {
    background: imageId && usable(imageId) ? { ...background, imageId } : background,
    objects: design.objects.filter((o) => o.kind !== 'image' || usable(o.mediaId)),
  };
}

/** `presentation.show` for a countdown item (starts counting now). */
export function countdownItemCommand(
  item: Extract<PlaylistItem, { kind: 'countdown' }>,
  context: Pick<ItemContext, 'styleFor' | 'now' | 'media'>,
): Extract<Command, { type: 'presentation.show' }> | null {
  const timer = countdownTimer(item, (context.now ?? Date.now)());
  if (!timer) return null;
  const title = countdownTitle(item);
  const design = usableDesign(
    item.design ?? defaultCountdownDesign({ label: item.label, clock: item.mode === 'clock' }),
    context.media,
  );
  return {
    type: 'presentation.show',
    source: {
      kind: 'timer',
      id: item.id,
      title,
      itemId: item.id,
      timer,
      design,
      onEnd: item.mode === 'clock' ? 'hold' : item.onEnd,
    },
    slides: [
      {
        label: item.mode === 'clock' ? 'Clock' : 'Countdown',
        text: title,
      },
    ],
    index: 0,
    style: context.styleFor(item, null),
  };
}

/** `presentation.show` for a playlist item, at its first or last slide. */
export function showItemCommand(
  item: PlaylistItem,
  context: ItemContext,
  at: 'first' | 'last',
): Command | null {
  if (item.kind === 'media') return videoItemCommand(item, context.media?.get(item.mediaId));
  if (item.kind === 'slides') {
    const show = slidesItemCommand(item, context);
    return show && { ...show, index: at === 'first' ? 0 : show.slides.length - 1 };
  }
  if (item.kind === 'countdown') return countdownItemCommand(item, context);
  if (item.kind !== 'song') return null;
  const song = context.songs.get(item.songId);
  if (!song) return null;
  const presentation = songPresentation(song, {
    itemId: item.id,
    ...(item.arrangementId ? { arrangementId: item.arrangementId } : {}),
  });
  if (!presentation) return null;
  return {
    type: 'presentation.show',
    ...presentation,
    index: at === 'first' ? 0 : presentation.slides.length - 1,
    style: context.styleFor(item, song),
  };
}

/** Live state needed to decide where Next/Previous go. */
export interface NavigationState {
  presentation: { source: PresentationSource; slides: readonly unknown[]; index: number } | null;
  slideVisible: boolean;
}

/**
 * Next / Previous across the service (R-PL-3): past the last slide of an item, Next takes the
 * first slide of the next item; before the first slide, Previous takes the last slide of the
 * previous item. Returns null when the Engine's own step is right (inside an item, or after
 * Clear text, or at the end of the service).
 */
export function crossItemCommand(
  command: Command,
  state: NavigationState,
  context: ItemContext,
): Command | null {
  const presentation = state.presentation;
  const itemId = presentation?.source.itemId;
  if (!presentation || !itemId || !state.slideVisible) return null;
  if (
    command.type === 'presentation.next' &&
    presentation.index >= presentation.slides.length - 1
  ) {
    let item = adjacentPlayableItem(context.items, itemId, 1);
    while (item) {
      const show = showItemCommand(item, context, 'first');
      if (show) return show;
      item = adjacentPlayableItem(context.items, item.id, 1);
    }
  }
  if (command.type === 'presentation.previous' && presentation.index <= 0) {
    let item = adjacentPlayableItem(context.items, itemId, -1);
    while (item) {
      const show = showItemCommand(item, context, 'last');
      if (show) return show;
      item = adjacentPlayableItem(context.items, item.id, -1);
    }
  }
  return null;
}

/** What comes after the live slide: the next slide, or the first slide of the next item. */
export function nextSlidePreview(
  state: NavigationState & { presentation: { slides: readonly PresentationSlide[] } | null },
  context: ItemContext,
): { label: string; text: string; itemTitle: string | null } | null {
  const presentation = state.presentation;
  if (!presentation) return null;
  const following = presentation.slides[presentation.index + 1];
  if (following) return { ...following, itemTitle: null };
  const itemId = presentation.source.itemId;
  if (!itemId) return null;
  let item = adjacentPlayableItem(context.items, itemId, 1);
  while (item) {
    const show = showItemCommand(item, context, 'first');
    if (show?.type === 'presentation.show') {
      const first = show.slides[0];
      if (first) return { ...first, itemTitle: show.source.title };
    }
    item = adjacentPlayableItem(context.items, item.id, 1);
  }
  return null;
}
