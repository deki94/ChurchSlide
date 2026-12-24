import { z } from 'zod';
import {
  HexColorSchema,
  PresentationSlideSchema,
  PresentationSourceSchema,
  ScreenModeSchema,
  type Command,
} from './commands';
import { SlideStyleSchema } from './theme';
import type { LiveState } from './live-state';

/**
 * What is saved continuously so the show can resume after a crash or power cut (R-REL-5).
 * Media are stored by file path, because media ids are only valid while the app runs
 * (until the media library exists, ROADMAP M6).
 */
export const RecoverySnapshotSchema = z.object({
  version: z.literal(1),
  savedAt: z.string(),
  screenMode: ScreenModeSchema,
  slideText: z.string().nullable(),
  /** Look of the free text slide (added in M4). */
  slideStyle: SlideStyleSchema.optional(),
  /** Live item and cursor (added in ROADMAP 3.5; older files have none). */
  presentation: z
    .object({
      source: PresentationSourceSchema,
      slides: z.array(PresentationSlideSchema).min(1),
      index: z.number().int().min(0),
      style: SlideStyleSchema.optional(),
    })
    .nullable()
    .optional(),
  background: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('color'), color: HexColorSchema }),
      z.object({ kind: z.literal('video'), path: z.string().min(1), loop: z.boolean() }),
      z.object({ kind: z.literal('image'), path: z.string().min(1) }),
    ])
    .nullable(),
});
export type RecoverySnapshot = z.infer<typeof RecoverySnapshotSchema>;

/** Builds a snapshot from live state. `pathForMediaId` returns null for unknown media (skipped). */
export function toRecoverySnapshot(
  state: LiveState,
  pathForMediaId: (mediaId: string) => string | null,
  now: Date,
): RecoverySnapshot {
  const { background, slide } = state.layers;
  let savedBackground: RecoverySnapshot['background'] = null;
  if (background?.kind === 'color') savedBackground = { kind: 'color', color: background.color };
  if (background?.kind === 'image') {
    const path = pathForMediaId(background.mediaId);
    if (path) savedBackground = { kind: 'image', path };
  }
  if (background?.kind === 'video') {
    const path = pathForMediaId(background.mediaId);
    if (path) savedBackground = { kind: 'video', path, loop: background.loop };
  }
  return {
    version: 1,
    savedAt: now.toISOString(),
    screenMode: state.screenMode,
    // A live timer counts as visible (its text is the slide's title), so resume keeps it.
    slideText:
      slide?.kind === 'text'
        ? slide.text
        : slide?.kind === 'timer' || slide?.kind === 'design'
          ? (state.presentation?.slides[state.presentation.index]?.text ?? '')
          : null,
    presentation: state.presentation,
    ...(slide?.kind === 'text' && !state.presentation ? { slideStyle: slide.style } : {}),
    background: savedBackground,
  };
}

/** True when the snapshot has nothing worth resuming. */
export function isEmptySnapshot(snapshot: RecoverySnapshot): boolean {
  return (
    snapshot.slideText === null &&
    !snapshot.presentation &&
    snapshot.background === null &&
    snapshot.screenMode === 'normal'
  );
}

/**
 * Commands that bring the outputs back to the snapshot. Order matters: background and
 * text first, screen mode last (taking text live resets the mode to normal).
 */
export function commandsFromSnapshot(
  snapshot: RecoverySnapshot,
  mediaIdForPath: (path: string) => string,
): Command[] {
  const commands: Command[] = [];
  if (snapshot.background?.kind === 'color') {
    commands.push({ type: 'background.set', background: snapshot.background });
  } else if (snapshot.background?.kind === 'image') {
    commands.push({
      type: 'background.set',
      background: { kind: 'image', mediaId: mediaIdForPath(snapshot.background.path) },
    });
  } else if (snapshot.background?.kind === 'video') {
    commands.push({
      type: 'background.set',
      background: {
        kind: 'video',
        mediaId: mediaIdForPath(snapshot.background.path),
        loop: snapshot.background.loop,
      },
    });
  }
  if (snapshot.presentation?.source.kind === 'video') {
    // A video is not restarted by itself (it could play sound mid-sermon); the operator starts it.
  } else if (snapshot.presentation) {
    commands.push({ type: 'presentation.show', ...snapshot.presentation });
    if (snapshot.slideText === null) commands.push({ type: 'layer.clear', layer: 'slide' });
  } else if (snapshot.slideText !== null) {
    commands.push({
      type: 'slide.showText',
      text: snapshot.slideText,
      ...(snapshot.slideStyle ? { style: snapshot.slideStyle } : {}),
    });
  }
  commands.push({ type: 'screen.setMode', mode: snapshot.screenMode });
  return commands;
}
