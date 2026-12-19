import type { BackgroundContent, Command } from './commands';

export interface TextSlideContent {
  kind: 'text';
  text: string;
}

export type SlideContent = TextSlideContent;

/**
 * What is currently live on the outputs (runtime state, not a library entity).
 * Layers are rendered bottom to top: background, slide, overlay (ADR-0005).
 * The overlay layer gets content in later roadmap steps.
 */
export interface LiveState {
  /** Increments on every change. Lets views ignore stale updates. */
  revision: number;
  layers: {
    background: BackgroundContent | null;
    slide: SlideContent | null;
  };
}

export const initialLiveState: LiveState = {
  revision: 0,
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

function withLayers(state: LiveState, layers: Partial<LiveState['layers']>): LiveState {
  return { revision: state.revision + 1, layers: { ...state.layers, ...layers } };
}

/**
 * Pure reducer: returns the next live state for a validated command.
 * Returns the same object when nothing changed.
 */
export function applyCommand(state: LiveState, command: Command): LiveState {
  switch (command.type) {
    case 'slide.showText': {
      const current = state.layers.slide;
      if (current?.kind === 'text' && current.text === command.text) return state;
      return withLayers(state, { slide: { kind: 'text', text: command.text } });
    }
    case 'background.set': {
      if (sameBackground(state.layers.background, command.background)) return state;
      return withLayers(state, { background: command.background });
    }
    case 'layer.clear': {
      const all = command.layer === 'all';
      const changes: Partial<LiveState['layers']> = {};
      if ((all || command.layer === 'slide') && state.layers.slide !== null) changes.slide = null;
      if ((all || command.layer === 'background') && state.layers.background !== null) {
        changes.background = null;
      }
      return Object.keys(changes).length === 0 ? state : withLayers(state, changes);
    }
  }
}
