import type { BackgroundContent, Command, ScreenMode } from './commands';

export interface TextSlideContent {
  kind: 'text';
  text: string;
}

export type SlideContent = TextSlideContent;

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
  layers: {
    background: BackgroundContent | null;
    slide: SlideContent | null;
  };
}

export const initialLiveState: LiveState = {
  revision: 0,
  screenMode: 'normal',
  logoMediaId: null,
  layers: { background: null, slide: null },
};

function sameBackground(a: BackgroundContent | null, b: BackgroundContent | null): boolean {
  if (a === null || b === null) return a === b;
  switch (a.kind) {
    case 'color':
      return b.kind === 'color' && a.color.toLowerCase() === b.color.toLowerCase();
    case 'video':
      return b.kind === 'video' && a.mediaId === b.mediaId && a.loop === b.loop;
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

/**
 * Pure reducer: returns the next live state for a validated command.
 * Returns the same object when nothing changed.
 */
export function applyCommand(state: LiveState, command: Command): LiveState {
  switch (command.type) {
    case 'slide.showText': {
      const current = state.layers.slide;
      const sameText = current?.kind === 'text' && current.text === command.text;
      // Taking a slide live always makes it visible: it leaves black/logo mode.
      if (sameText && state.screenMode === 'normal') return state;
      return change(state, {
        screenMode: 'normal',
        layers: { slide: { kind: 'text', text: command.text } },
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
