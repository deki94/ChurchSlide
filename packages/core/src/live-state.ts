import type {
  BackgroundContent,
  Command,
  PresentationSlide,
  PresentationSource,
  ScreenMode,
} from './commands';
import { DEFAULT_SLIDE_STYLE, type SlideStyle } from './theme';
import type { TimerContent } from './timer';
import type { SlideDesign } from './slide-design';

export interface TextSlideContent {
  kind: 'text';
  text: string;
  /** Resolved look (theme), so output windows need nothing else to draw it. */
  style: SlideStyle;
  /** Picture filling the screen behind the text (announcement slides). */
  imageId?: string;
}

/** Playback of the live video. Outputs re-sync (seek + play/pause) whenever `sync` changes. */
export interface VideoPlayback {
  playing: boolean;
  positionMs: number;
  sync: number;
}

/** A video in front of the background (playlist media item). */
export interface VideoSlideContent {
  kind: 'video';
  mediaId: string;
  loop: boolean;
  audio: boolean;
  playback: VideoPlayback;
}

/** A countdown or clock; outputs draw the time themselves from the system clock. */
export interface TimerSlideContent {
  kind: 'timer';
  timer: TimerContent;
  design: SlideDesign;
}

/** A slide made in the slide editor (objects on the canvas). */
export interface DesignSlideContent {
  kind: 'design';
  design: SlideDesign;
}

export type SlideContent =
  TextSlideContent | VideoSlideContent | TimerSlideContent | DesignSlideContent;

/** The item that is live and which of its slides is shown (cursor). */
export interface Presentation {
  source: PresentationSource;
  slides: PresentationSlide[];
  index: number;
  style: SlideStyle;
}

/**
 * What is currently live on the outputs (runtime state, not a library entity).
 * Layers are rendered bottom to top: background, slide, overlay (ADR-0005).
 * The overlay layer gets content (countdowns, messages) in later roadmap steps.
 */
export interface LiveState {
  /** Increments on every change. Lets views ignore stale updates. */
  revision: number;
  /** `black` / `logo` hide all layers without clearing them. */
  screenMode: ScreenMode;
  /** Image shown in logo mode. */
  logoMediaId: string | null;
  /** Live item with its slide snapshot; null for free text or nothing. */
  presentation: Presentation | null;
  layers: {
    background: BackgroundContent | null;
    slide: SlideContent | null;
  };
}

export const initialLiveState: LiveState = {
  revision: 0,
  screenMode: 'normal',
  logoMediaId: null,
  presentation: null,
  layers: { background: null, slide: null },
};

function sameBackground(a: BackgroundContent | null, b: BackgroundContent | null): boolean {
  if (a === null || b === null) return a === b;
  switch (a.kind) {
    case 'color':
      return b.kind === 'color' && a.color.toLowerCase() === b.color.toLowerCase();
    case 'video':
      return b.kind === 'video' && a.mediaId === b.mediaId && a.loop === b.loop;
    case 'image':
      return b.kind === 'image' && a.mediaId === b.mediaId;
  }
}

type LiveChanges = Partial<Omit<LiveState, 'revision' | 'layers'>> & {
  layers?: Partial<LiveState['layers']>;
};

function change(state: LiveState, changes: LiveChanges): LiveState {
  return {
    ...state,
    ...changes,
    revision: state.revision + 1,
    layers: { ...state.layers, ...changes.layers },
  };
}

/** Shows slide `index` of the presentation (clamped). Leaves black/logo like any slide change. */
function showPresentationSlide(
  state: LiveState,
  presentation: Presentation,
  index: number,
): LiveState {
  const clamped = Math.min(Math.max(index, 0), presentation.slides.length - 1);
  const slide = presentation.slides[clamped];
  if (!slide) return state;
  const current = state.layers.slide;
  const unchanged =
    state.presentation === presentation &&
    presentation.index === clamped &&
    state.screenMode === 'normal' &&
    (presentation.source.kind === 'video'
      ? current?.kind === 'video'
      : presentation.source.kind === 'timer'
        ? current?.kind === 'timer'
        : slide.design
          ? current?.kind === 'design' && current.design === slide.design
          : current?.kind === 'text' &&
            current.text === slide.text &&
            current.imageId === slide.imageId &&
            current.style === presentation.style);
  if (unchanged) return state;
  const source = presentation.source;
  const content: SlideContent =
    source.kind === 'timer'
      ? { kind: 'timer', timer: source.timer, design: source.design }
      : slide.design
        ? { kind: 'design', design: slide.design }
        : source.kind === 'video'
          ? {
              kind: 'video',
              mediaId: source.id,
              loop: source.loop,
              audio: source.audio,
              playback: { playing: true, positionMs: 0, sync: state.revision + 1 },
            }
          : {
              kind: 'text',
              text: slide.text,
              style: presentation.style,
              ...(slide.imageId ? { imageId: slide.imageId } : {}),
            };
  return change(state, {
    screenMode: 'normal',
    presentation:
      presentation.index === clamped ? presentation : { ...presentation, index: clamped },
    layers: { slide: content },
  });
}

/** Moves the cursor by `delta`. After Clear text, Next shows the following slide. */
function stepPresentation(state: LiveState, delta: 1 | -1): LiveState {
  const presentation = state.presentation;
  if (!presentation) return state;
  const target = presentation.index + delta;
  if (target < 0 || target >= presentation.slides.length) {
    // At the start or end: re-show the current slide if it was cleared, otherwise nothing.
    return state.layers.slide === null
      ? showPresentationSlide(state, presentation, presentation.index)
      : state;
  }
  return showPresentationSlide(state, presentation, target);
}

/**
 * Pure reducer: returns the next live state for a validated command.
 * Returns the same object when nothing changed.
 */
export function applyCommand(state: LiveState, command: Command): LiveState {
  switch (command.type) {
    case 'slide.showText': {
      const current = state.layers.slide;
      const style = command.style ?? DEFAULT_SLIDE_STYLE;
      const sameText =
        current?.kind === 'text' &&
        current.text === command.text &&
        JSON.stringify(current.style) === JSON.stringify(style);
      // Taking a slide live always makes it visible: it leaves black/logo mode.
      if (sameText && state.screenMode === 'normal') return state;
      return change(state, {
        screenMode: 'normal',
        presentation: null,
        layers: { slide: { kind: 'text', text: command.text, style } },
      });
    }
    case 'presentation.show': {
      const presentation: Presentation = {
        source: command.source,
        slides: command.slides,
        index: command.index,
        style: command.style ?? DEFAULT_SLIDE_STYLE,
      };
      return showPresentationSlide({ ...state, presentation: null }, presentation, command.index);
    }
    case 'presentation.goto':
      return state.presentation
        ? showPresentationSlide(state, state.presentation, command.index)
        : state;
    case 'presentation.next':
      return stepPresentation(state, 1);
    case 'presentation.previous':
      return stepPresentation(state, -1);
    case 'video.playback': {
      const slide = state.layers.slide;
      if (slide?.kind !== 'video') return state;
      return change(state, {
        layers: {
          slide: {
            ...slide,
            playback: {
              playing: command.playing,
              positionMs: command.positionMs,
              sync: state.revision + 1,
            },
          },
        },
      });
    }
    case 'background.set': {
      // Changing the background does not leave black/logo mode (can be prepared hidden).
      if (sameBackground(state.layers.background, command.background)) return state;
      return change(state, { layers: { background: command.background } });
    }
    case 'layer.clear': {
      const all = command.layer === 'all';
      const layers: Partial<LiveState['layers']> = {};
      if ((all || command.layer === 'slide') && state.layers.slide !== null) layers.slide = null;
      if ((all || command.layer === 'background') && state.layers.background !== null) {
        layers.background = null;
      }
      return Object.keys(layers).length === 0 ? state : change(state, { layers });
    }
    case 'screen.setMode': {
      if (state.screenMode === command.mode) return state;
      return change(state, { screenMode: command.mode });
    }
    case 'logo.set': {
      if (state.logoMediaId === command.mediaId) return state;
      return change(state, { logoMediaId: command.mediaId });
    }
  }
}
