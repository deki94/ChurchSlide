import type { Command, DispatchResult, LiveState } from '@churchslide/core';

/** IPC channel names. The only contract between windows and the main process. */
export const IpcChannel = {
  dispatch: 'churchslide:dispatch',
  getState: 'churchslide:get-state',
  state: 'churchslide:state',
} as const;

/** API exposed to renderer windows by the preload script as `window.churchslide`. */
export interface ChurchSlideApi {
  dispatch(command: Command): Promise<DispatchResult>;
  getState(): Promise<LiveState>;
  /** Subscribes to live state pushes. Returns an unsubscribe function. */
  onState(listener: (state: LiveState) => void): () => void;
}
