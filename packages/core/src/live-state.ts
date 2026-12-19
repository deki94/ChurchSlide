import type { Command } from './commands';

export interface TextSlideContent {
  kind: 'text';
  text: string;
}

export type SlideContent = TextSlideContent;

/**
 * What is currently live on the outputs (runtime state, not a library entity).
 * Layers are rendered bottom to top: background, slide, overlay (ADR-0005).
 * Only the slide layer has content in this early version.
 */
export interface LiveState {
  /** Increments on every change. Lets views ignore stale updates. */
  revision: number;
  layers: {
    slide: SlideContent | null;
  };
}

export const initialLiveState: LiveState = {
  revision: 0,
  layers: { slide: null },
};

/**
 * Pure reducer: returns the next live state for a validated command.
 * Returns the same object when nothing changed.
 */
export function applyCommand(state: LiveState, command: Command): LiveState {
  switch (command.type) {
    case 'slide.showText': {
      const current = state.layers.slide;
      if (current?.kind === 'text' && current.text === command.text) return state;
      return {
        revision: state.revision + 1,
        layers: { ...state.layers, slide: { kind: 'text', text: command.text } },
      };
    }
    case 'layer.clear': {
      const clearsSlide = command.layer === 'slide' || command.layer === 'all';
      if (!clearsSlide || state.layers.slide === null) return state;
      return {
        revision: state.revision + 1,
        layers: { ...state.layers, slide: null },
      };
    }
  }
}
